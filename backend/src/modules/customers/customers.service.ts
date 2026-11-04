import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AuditService } from '../../common/audit/audit.service';
import { AuthUser } from '../../common/auth/auth.types';
import { PrismaService } from '../../common/database/prisma.service';
import type { CustomerDto } from './customers.controller';

@Injectable()
export class CustomersService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  list(search?: string) {
    const term = search?.trim();
    return this.prisma.customer.findMany({
      where: { active: true, ...(term ? { OR: [{ name: { contains: term, mode: 'insensitive' } }, { dui: { contains: term } }, { phone: { contains: term } }] } : {}) },
      orderBy: { createdAt: 'desc' },
    });
  }

  async create(data: CustomerDto) {
    await this.assertDuiAvailable(data.dui);
    return this.prisma.customer.create({ data: { ...data, email: data.email?.toLowerCase() ?? null, address: data.address ?? '' } });
  }

  async find(id: string) {
    const item = await this.prisma.customer.findUnique({ where: { id }, include: { vehicles: true } });
    if (!item) throw new NotFoundException('Cliente no encontrado');
    return item;
  }

  async update(id: string, data: Partial<CustomerDto>) {
    await this.find(id);
    await this.assertDuiAvailable(data.dui, id);
    return this.prisma.customer.update({ where: { id }, data: { ...data, email: data.email === undefined ? undefined : data.email?.toLowerCase() ?? null } });
  }

  /** Un DUI identifica a una sola persona: no puede repetirse entre clientes activos. */
  private async assertDuiAvailable(dui: string | null | undefined, exceptId?: string) {
    if (!dui) return;
    const existing = await this.prisma.customer.findFirst({ where: { dui, active: true, ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { name: true } });
    if (existing) throw new ConflictException(`Ya existe un cliente registrado con el DUI ${dui} (${existing.name}).`);
  }

  /** Baja logica: el cliente conserva su historial de facturas y vehiculos. */
  async remove(actor: AuthUser, id: string): Promise<void> {
    const before = await this.find(id);
    await this.prisma.customer.update({ where: { id }, data: { active: false } });
    await this.audit.log({ actorId: actor.id, action: 'CLIENTE_DESACTIVADO', entity: 'Customer', entityId: id, before: { name: before.name } });
  }
}
