import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { jwtVerify } from 'jose';
import { PrismaService } from '../database/prisma.service';
import { AuthUser, JWT_AUDIENCE, JWT_ISSUER } from './auth.types';

@Injectable()
export class JwtGuard implements CanActivate {
  private readonly secret: Uint8Array;

  constructor(config: ConfigService, private readonly prisma: PrismaService, private readonly reflector: Reflector) {
    this.secret = new TextEncoder().encode(config.getOrThrow<string>('JWT_ACCESS_SECRET'));
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (this.reflector.getAllAndOverride<boolean>('isPublic', [context.getHandler(), context.getClass()])) return true;
    const request = context.switchToHttp().getRequest<{ headers: { authorization?: string }; user?: AuthUser }>();
    const header = request.headers.authorization ?? '';
    const match = /^Bearer\s+(\S+)$/i.exec(header);
    if (!match) throw new UnauthorizedException('Token requerido');
    try {
      const { payload } = await jwtVerify(match[1], this.secret, { algorithms: ['HS256'], issuer: JWT_ISSUER, audience: JWT_AUDIENCE });
      if (!payload.sub) throw new Error('subject missing');
      // Se consulta el usuario en cada peticion: un usuario desactivado o con rol cambiado pierde acceso de inmediato.
      const user = await this.prisma.user.findUnique({ where: { id: payload.sub }, select: { id: true, name: true, role: true, active: true } });
      if (!user?.active) throw new Error('inactive user');
      request.user = { id: user.id, name: user.name, role: user.role };
      return true;
    } catch {
      throw new UnauthorizedException('Token invalido o expirado');
    }
  }
}
