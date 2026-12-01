import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { User } from '@prisma/client';
import * as argon2 from 'argon2';
import { createHash, randomBytes } from 'node:crypto';
import { SignJWT } from 'jose';
import { AuditService } from '../../common/audit/audit.service';
import { JWT_AUDIENCE, JWT_ISSUER, maxManualDiscount } from '../../common/auth/auth.types';
import { PrismaService } from '../../common/database/prisma.service';

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;
// Si dos pestanas renuevan a la vez, la segunda reutiliza un token recien rotado: no es robo.
const REUSE_GRACE_MS = 30_000;

export const PUBLIC_USER_FIELDS = { id: true, name: true, dui: true, phone: true, email: true, role: true, avatarUrl: true, baseSalary: true, commissionPercent: true, hiredAt: true, hasLicense: true, payFrequency: true } as const;

export interface SessionTokens { accessToken: string; refreshToken: string; refreshExpiresAt: Date; }

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

@Injectable()
export class AuthService {
  private readonly secret: Uint8Array;
  private readonly accessTtl: string;
  private readonly refreshTtlMs: number;
  private readonly frontDeskMaxDiscount: number;
  // Hash real para verificar cuando el usuario no existe y no revelar por tiempo de respuesta si existe.
  private readonly dummyHash = argon2.hash(randomBytes(16).toString('hex'), { type: argon2.argon2id });

  constructor(private readonly prisma: PrismaService, config: ConfigService, private readonly audit: AuditService) {
    this.secret = new TextEncoder().encode(config.getOrThrow<string>('JWT_ACCESS_SECRET'));
    this.accessTtl = config.get<string>('JWT_ACCESS_TTL', '15m');
    this.refreshTtlMs = Number(config.get<string>('REFRESH_TOKEN_TTL_DAYS', '7')) * 86_400_000;
    this.frontDeskMaxDiscount = Number(config.get<string>('MAX_FRONTDESK_DISCOUNT_PERCENT', '15'));
  }

  async login(identifier: string, password: string, ip: string) {
    const user = await this.findLoginCandidate(identifier.trim());
    const now = new Date();

    if (!user || !user.active) {
      await argon2.verify(await this.dummyHash, password);
      throw new UnauthorizedException('Credenciales invalidas');
    }
    if (user.lockedUntil && user.lockedUntil > now) {
      throw new UnauthorizedException(`Cuenta bloqueada temporalmente por intentos fallidos. Intente despues de ${LOCK_MINUTES} minutos.`);
    }
    if (!(await argon2.verify(user.passwordHash, password))) {
      const attempts = user.failedLoginAttempts + 1;
      const lock = attempts >= MAX_FAILED_ATTEMPTS;
      await this.prisma.user.update({ where: { id: user.id }, data: { failedLoginAttempts: lock ? 0 : attempts, lockedUntil: lock ? new Date(now.getTime() + LOCK_MINUTES * 60_000) : null } });
      await this.audit.log({ actorId: user.id, action: lock ? 'LOGIN_BLOQUEADO' : 'LOGIN_FALLIDO', entity: 'User', entityId: user.id, ip });
      throw new UnauthorizedException('Credenciales invalidas');
    }

    await this.prisma.user.update({ where: { id: user.id }, data: { failedLoginAttempts: 0, lockedUntil: null } });
    // Limpieza para que la tabla de sesiones no crezca indefinidamente.
    await this.prisma.refreshToken.deleteMany({ where: { userId: user.id, OR: [{ expiresAt: { lt: now } }, { revokedAt: { lt: new Date(now.getTime() - 86_400_000) } }] } });
    await this.audit.log({ actorId: user.id, action: 'LOGIN', entity: 'User', entityId: user.id, ip });
    return { tokens: await this.issueTokens(user.id, user.role), user: await this.me(user.id) };
  }

  async refresh(rawToken: string | undefined) {
    if (!rawToken) throw new UnauthorizedException('Sesion expirada');
    const stored = await this.prisma.refreshToken.findUnique({ where: { tokenHash: sha256(rawToken) }, include: { user: { select: { id: true, role: true, active: true } } } });
    const now = new Date();
    if (!stored || stored.expiresAt <= now || !stored.user.active) throw new UnauthorizedException('Sesion expirada');

    if (stored.revokedAt) {
      if (now.getTime() - stored.revokedAt.getTime() > REUSE_GRACE_MS) {
        // Reuso de un token ya rotado: posible robo. Se cierran todas las sesiones del usuario.
        await this.prisma.refreshToken.deleteMany({ where: { userId: stored.userId } });
        await this.audit.log({ actorId: stored.userId, action: 'REFRESH_REUTILIZADO', entity: 'User', entityId: stored.userId });
        throw new UnauthorizedException('Sesion expirada');
      }
    } else {
      const rotated = await this.prisma.refreshToken.updateMany({ where: { id: stored.id, revokedAt: null }, data: { revokedAt: now } });
      if (rotated.count === 0) throw new UnauthorizedException('Sesion expirada');
    }
    return { tokens: await this.issueTokens(stored.user.id, stored.user.role), user: await this.me(stored.user.id) };
  }

  async logout(rawToken: string | undefined): Promise<void> {
    if (!rawToken) return;
    await this.prisma.refreshToken.deleteMany({ where: { tokenHash: sha256(rawToken) } });
  }

  async me(id: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id }, select: PUBLIC_USER_FIELDS });
    return { ...user, maxDiscountPercent: maxManualDiscount(user.role, this.frontDeskMaxDiscount) };
  }

  async updateProfile(id: string, data: { name?: string; phone?: string; email?: string | null; avatarUrl?: string | null }) {
    const updated = await this.prisma.user.update({ where: { id }, data: { ...data, email: data.email === undefined ? undefined : data.email?.toLowerCase() ?? null }, select: PUBLIC_USER_FIELDS });
    await this.audit.log({ actorId: id, action: 'PERFIL_ACTUALIZADO', entity: 'User', entityId: id, after: { name: updated.name, phone: updated.phone, email: updated.email } });
    return this.me(id);
  }

  async changePassword(id: string, currentPassword: string, newPassword: string): Promise<void> {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id } });
    if (!(await argon2.verify(user.passwordHash, currentPassword))) throw new BadRequestException('La contrasena actual no es correcta.');
    if (currentPassword === newPassword) throw new BadRequestException('La nueva contrasena debe ser diferente a la actual.');
    const passwordHash = await argon2.hash(newPassword, { type: argon2.argon2id });
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id }, data: { passwordHash } }),
      // Cierra las demas sesiones abiertas con la contrasena anterior.
      this.prisma.refreshToken.deleteMany({ where: { userId: id } }),
    ]);
    await this.audit.log({ actorId: id, action: 'CONTRASENA_CAMBIADA', entity: 'User', entityId: id });
  }

  async refreshAfterPasswordChange(id: string) {
    const user = await this.prisma.user.findUniqueOrThrow({ where: { id }, select: { id: true, role: true } });
    return { tokens: await this.issueTokens(user.id, user.role) };
  }

  async issueTokens(userId: string, role: User['role']): Promise<SessionTokens> {
    const accessToken = await new SignJWT({ role }).setProtectedHeader({ alg: 'HS256', typ: 'JWT' }).setSubject(userId).setIssuer(JWT_ISSUER).setAudience(JWT_AUDIENCE).setIssuedAt().setExpirationTime(this.accessTtl).sign(this.secret);
    const refreshToken = randomBytes(48).toString('base64url');
    const refreshExpiresAt = new Date(Date.now() + this.refreshTtlMs);
    await this.prisma.refreshToken.create({ data: { userId, tokenHash: sha256(refreshToken), expiresAt: refreshExpiresAt } });
    return { accessToken, refreshToken, refreshExpiresAt };
  }

  /** DUI o correo identifican de forma unica; el nombre solo se acepta si no esta repetido. */
  private async findLoginCandidate(identifier: string): Promise<User | null> {
    if (!identifier) return null;
    const byKey = await this.prisma.user.findFirst({ where: { OR: [{ dui: identifier }, { email: identifier.toLowerCase() }] } });
    if (byKey) return byKey;
    const byName = await this.prisma.user.findMany({ where: { active: true, name: { equals: identifier, mode: 'insensitive' } }, take: 2 });
    return byName.length === 1 ? byName[0] : null;
  }
}
