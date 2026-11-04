import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, User, UserRole } from '@prisma/client';
import * as argon2 from 'argon2';
import { AuditService } from '../../common/audit/audit.service';
import { AuthUser, isManagement } from '../../common/auth/auth.types';
import { PrismaService } from '../../common/database/prisma.service';
import { parseDateOnly } from '../../common/utils/dates';
import { PUBLIC_USER_FIELDS } from '../auth/auth.service';
import { CreateUserDto, UpdateUserDto } from './users.dto';

const PRIVILEGED: UserRole[] = [UserRole.ADMINISTRADOR, UserRole.SUPER_USUARIO];
const BASIC_FIELDS = { id: true, name: true, role: true, avatarUrl: true } as const;

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  /** Gerencia ve fichas completas; el resto solo lo necesario para asignar mecanicos. */
  list(actor: AuthUser) {
    return this.prisma.user.findMany({ where: { active: true }, orderBy: { name: 'asc' }, select: isManagement(actor.role) ? PUBLIC_USER_FIELDS : BASIC_FIELDS });
  }

  async create(actor: AuthUser, dto: CreateUserDto) {
    this.assertCanAssignRole(actor, dto.role);
    const { password, hiredAt, email, ...rest } = dto;
    const created = await this.prisma.user.create({
      data: { ...rest, email: email?.toLowerCase() ?? null, hiredAt: this.date(hiredAt), passwordHash: await argon2.hash(password, { type: argon2.argon2id }) },
      select: PUBLIC_USER_FIELDS,
    });
    await this.audit.log({ actorId: actor.id, action: 'USUARIO_CREADO', entity: 'User', entityId: created.id, after: { name: created.name, role: created.role } });
    return created;
  }

  async update(actor: AuthUser, id: string, dto: UpdateUserDto) {
    const target = await this.findActive(id);
    this.assertCanManage(actor, target);
    const roleChanges = dto.role !== undefined && dto.role !== target.role;
    if (roleChanges) {
      if (actor.id === target.id) throw new BadRequestException('No puede cambiar su propio cargo.');
      this.assertCanAssignRole(actor, dto.role!);
      if (target.role === UserRole.SUPER_USUARIO) await this.assertNotLastSuperUser(target.id);
    }
    if (dto.password !== undefined && actor.role !== UserRole.SUPER_USUARIO) throw new ForbiddenException('Solo un Super Usuario puede cambiar contrasenas de otros empleados.');

    const { password, hiredAt, email, ...rest } = dto;
    const data: Prisma.UserUpdateInput = { ...rest };
    if (hiredAt) data.hiredAt = this.date(hiredAt);
    if (email !== undefined) data.email = email?.toLowerCase() ?? null;
    if (password) data.passwordHash = await argon2.hash(password, { type: argon2.argon2id });

    const updated = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.update({ where: { id }, data, select: PUBLIC_USER_FIELDS });
      // Cambio de contrasena o de cargo: se cierran sus sesiones para aplicar el cambio de inmediato.
      if (password || roleChanges) await tx.refreshToken.deleteMany({ where: { userId: id } });
      return user;
    });
    await this.audit.log({ actorId: actor.id, action: password ? 'USUARIO_ACTUALIZADO_CON_CONTRASENA' : 'USUARIO_ACTUALIZADO', entity: 'User', entityId: id, before: { name: target.name, role: target.role, baseSalary: target.baseSalary }, after: { name: updated.name, role: updated.role, baseSalary: updated.baseSalary } });
    return updated;
  }

  /** Baja logica: se conserva el historial de facturas, pagos y auditoria del empleado. */
  async deactivate(actor: AuthUser, id: string): Promise<void> {
    if (actor.id === id) throw new BadRequestException('No puede desactivar su propio usuario.');
    const target = await this.findActive(id);
    this.assertCanManage(actor, target);
    if (target.role === UserRole.SUPER_USUARIO) await this.assertNotLastSuperUser(id);
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id }, data: { active: false } }),
      this.prisma.refreshToken.deleteMany({ where: { userId: id } }),
      this.prisma.vehicle.updateMany({ where: { assignedMechanicId: id, status: { not: 'ENTREGADO' } }, data: { assignedMechanicId: null } }),
    ]);
    await this.audit.log({ actorId: actor.id, action: 'USUARIO_DESACTIVADO', entity: 'User', entityId: id, before: { name: target.name, role: target.role } });
  }

  private async findActive(id: string): Promise<User> {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user?.active) throw new NotFoundException('Empleado no encontrado');
    return user;
  }

  private assertCanAssignRole(actor: AuthUser, role: UserRole): void {
    if (PRIVILEGED.includes(role) && actor.role !== UserRole.SUPER_USUARIO) throw new ForbiddenException('Solo un Super Usuario puede asignar los cargos Administrador o Super Usuario.');
  }

  private assertCanManage(actor: AuthUser, target: User): void {
    if (actor.role !== UserRole.SUPER_USUARIO && PRIVILEGED.includes(target.role) && actor.id !== target.id) throw new ForbiddenException('Solo un Super Usuario puede modificar a Administradores o Super Usuarios.');
  }

  private async assertNotLastSuperUser(excludingId: string): Promise<void> {
    const others = await this.prisma.user.count({ where: { role: UserRole.SUPER_USUARIO, active: true, id: { not: excludingId } } });
    if (others === 0) throw new ConflictException('Debe existir al menos un Super Usuario activo.');
  }

  private date(value: string): Date {
    try { return parseDateOnly(value); } catch { throw new BadRequestException('Fecha de contratacion invalida.'); }
  }
}
