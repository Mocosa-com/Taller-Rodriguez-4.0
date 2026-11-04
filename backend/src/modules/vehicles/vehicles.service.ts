import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma, UserRole, VehicleStatus } from '@prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { AuthUser } from '../../common/auth/auth.types';
import { PrismaService } from '../../common/database/prisma.service';
import { dateIn, dateOnly, dateOnlyToTimestamp, parseDateOnly, todayIn } from '../../common/utils/dates';
import type { UpdateVehicleDto, VehicleDto } from './vehicles.controller';

const VEHICLE_INCLUDE = {
  customer: { select: { id: true, name: true } },
  assignedMechanic: { select: { id: true, name: true } },
  workOrders: { orderBy: { openedAt: 'asc' }, include: { tasks: { orderBy: { createdAt: 'asc' } } } },
} satisfies Prisma.VehicleInclude;

// Un mecanico solo puede avanzar el trabajo, no reasignar dueno, placa ni datos del vehiculo.
const MECHANIC_FIELDS = new Set(['status', 'diagnosis']);

@Injectable()
export class VehiclesService {
  private readonly timeZone: string;

  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService, config: ConfigService) {
    this.timeZone = config.get<string>('APP_TIMEZONE', 'America/El_Salvador');
  }

  list(customerId?: string) {
    return this.prisma.vehicle.findMany({ where: customerId ? { customerId } : undefined, include: VEHICLE_INCLUDE, orderBy: { intakeAt: 'desc' } });
  }

  async create(actor: AuthUser, dto: VehicleDto) {
    await this.assertCustomer(dto.customerId);
    if (dto.assignedMechanicId) await this.assertMechanic(dto.assignedMechanicId);
    this.assertYear(dto.modelYear);
    const { intakeAt, status, estimatedExitOn, ...data } = dto;
    const delivered = status === VehicleStatus.ENTREGADO;
    this.assertExitDate(intakeAt ?? todayIn(this.timeZone), estimatedExitOn);
    const vehicle = await this.prisma.vehicle.create({ data: { ...data, estimatedExitOn: estimatedExitOn ? parseDateOnly(estimatedExitOn) : null, plate: data.plate ?? null, assignedMechanicId: data.assignedMechanicId ?? null, diagnosis: data.diagnosis ?? '', status: status ?? VehicleStatus.EN_REVISION, intakeAt: intakeAt ? this.date(intakeAt) : undefined, deliveredAt: delivered ? new Date() : null }, include: VEHICLE_INCLUDE });
    await this.audit.log({ actorId: actor.id, action: 'VEHICULO_INGRESADO', entity: 'Vehicle', entityId: vehicle.id, after: { plate: vehicle.plate, customerId: vehicle.customerId } });
    return vehicle;
  }

  async find(id: string) {
    const vehicle = await this.prisma.vehicle.findUnique({ where: { id }, include: { ...VEHICLE_INCLUDE, invoices: { select: { id: true, code: true, total: true, status: true, issuedAt: true } } } });
    if (!vehicle) throw new NotFoundException('Vehiculo no encontrado');
    return vehicle;
  }

  async update(actor: AuthUser, id: string, dto: UpdateVehicleDto) {
    if (actor.role === UserRole.MECANICO) {
      const forbidden = Object.keys(dto).filter((key) => (dto as Record<string, unknown>)[key] !== undefined && !MECHANIC_FIELDS.has(key));
      if (forbidden.length) throw new ForbiddenException('Un mecanico solo puede actualizar el estado y el diagnostico del vehiculo.');
    }
    const before = await this.prisma.vehicle.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Vehiculo no encontrado');
    if (dto.customerId && dto.customerId !== before.customerId) await this.assertCustomer(dto.customerId);
    if (dto.assignedMechanicId && dto.assignedMechanicId !== before.assignedMechanicId) await this.assertMechanic(dto.assignedMechanicId);
    if (dto.modelYear !== undefined) this.assertYear(dto.modelYear);

    const { intakeAt, estimatedExitOn, ...data } = dto;
    const update: Prisma.VehicleUncheckedUpdateInput = { ...data };
    if (intakeAt !== undefined || estimatedExitOn !== undefined) {
      const exit = estimatedExitOn !== undefined ? estimatedExitOn : before.estimatedExitOn ? dateOnly(before.estimatedExitOn) : null;
      this.assertExitDate(intakeAt ?? dateIn(before.intakeAt, this.timeZone), exit);
      if (estimatedExitOn !== undefined) update.estimatedExitOn = estimatedExitOn ? parseDateOnly(estimatedExitOn) : null;
    }
    if (intakeAt) update.intakeAt = this.date(intakeAt);
    if (dto.status && dto.status !== before.status) {
      update.deliveredAt = dto.status === VehicleStatus.ENTREGADO ? new Date() : null;
    }

    return this.prisma.$transaction(async (tx) => {
      const vehicle = await tx.vehicle.update({ where: { id }, data: update, include: VEHICLE_INCLUDE });
      if (dto.status && dto.status !== before.status) {
        // Entregar cierra las ordenes de trabajo abiertas; su historial queda intacto.
        if (dto.status === VehicleStatus.ENTREGADO) await tx.workOrder.updateMany({ where: { vehicleId: id, status: 'ABIERTA' }, data: { status: 'CERRADA', closedAt: new Date() } });
        await this.audit.log({ actorId: actor.id, action: 'VEHICULO_ESTADO', entity: 'Vehicle', entityId: id, before: { status: before.status }, after: { status: dto.status } }, tx);
      }
      return dto.status === VehicleStatus.ENTREGADO ? tx.vehicle.findUniqueOrThrow({ where: { id }, include: VEHICLE_INCLUDE }) : vehicle;
    });
  }

  /** Agrega un trabajo realizado a la orden de trabajo abierta (o abre una nueva). */
  async addTask(actor: AuthUser, vehicleId: string, description: string) {
    const vehicle = await this.prisma.vehicle.findUnique({ where: { id: vehicleId } });
    if (!vehicle) throw new NotFoundException('Vehiculo no encontrado');
    if (vehicle.status === VehicleStatus.ENTREGADO) throw new UnprocessableEntityException('El vehiculo ya fue entregado; no se pueden agregar trabajos.');
    return this.prisma.$transaction(async (tx) => {
      const open = await tx.workOrder.findFirst({ where: { vehicleId, status: 'ABIERTA' }, orderBy: { openedAt: 'desc' } });
      const order = open ?? await tx.workOrder.create({ data: { vehicleId, mechanicId: vehicle.assignedMechanicId, diagnosis: vehicle.diagnosis } });
      await tx.workOrderTask.create({ data: { workOrderId: order.id, description, completed: true, completedAt: new Date() } });
      await this.audit.log({ actorId: actor.id, action: 'TRABAJO_REGISTRADO', entity: 'Vehicle', entityId: vehicleId, after: { description } }, tx);
      return tx.vehicle.findUniqueOrThrow({ where: { id: vehicleId }, include: VEHICLE_INCLUDE });
    });
  }

  async removeTask(actor: AuthUser, vehicleId: string, taskId: string) {
    const task = await this.prisma.workOrderTask.findUnique({ where: { id: taskId }, include: { workOrder: { select: { vehicleId: true, status: true } } } });
    if (!task || task.workOrder.vehicleId !== vehicleId) throw new NotFoundException('Trabajo no encontrado');
    if (task.workOrder.status !== 'ABIERTA') throw new UnprocessableEntityException('No se pueden borrar trabajos de una orden cerrada.');
    await this.prisma.workOrderTask.delete({ where: { id: taskId } });
    await this.audit.log({ actorId: actor.id, action: 'TRABAJO_ELIMINADO', entity: 'Vehicle', entityId: vehicleId, before: { description: task.description } });
    return this.prisma.vehicle.findUniqueOrThrow({ where: { id: vehicleId }, include: VEHICLE_INCLUDE });
  }

  private async assertCustomer(id: string): Promise<void> {
    const customer = await this.prisma.customer.findUnique({ where: { id }, select: { active: true } });
    if (!customer?.active) throw new UnprocessableEntityException('El cliente seleccionado no existe.');
  }

  private async assertMechanic(id: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id }, select: { active: true } });
    if (!user?.active) throw new UnprocessableEntityException('El empleado asignado no existe o esta inactivo.');
  }

  /**
   * Elimina un vehiculo registrado por error. Si ya tiene facturas no se borra (perderia el historial
   * contable): en ese caso se debe entregar para que pase al historial.
   */
  async remove(actor: AuthUser, id: string): Promise<void> {
    const vehicle = await this.prisma.vehicle.findUnique({ where: { id }, include: { _count: { select: { invoices: true } } } });
    if (!vehicle) throw new NotFoundException('Vehiculo no encontrado');
    if (vehicle._count.invoices > 0) throw new ConflictException('El vehiculo tiene facturas registradas y no se puede eliminar; marquelo como entregado para pasarlo al historial.');
    await this.prisma.$transaction(async (tx) => {
      await tx.workOrderTask.deleteMany({ where: { workOrder: { vehicleId: id } } });
      await tx.workOrder.deleteMany({ where: { vehicleId: id } });
      await tx.vehicle.delete({ where: { id } });
      await this.audit.log({ actorId: actor.id, action: 'VEHICULO_ELIMINADO', entity: 'Vehicle', entityId: id, before: { plate: vehicle.plate, make: vehicle.make, model: vehicle.model, customerId: vehicle.customerId, status: vehicle.status } }, tx);
    });
  }

  private assertExitDate(intake: string, exit: string | null | undefined): void {
    if (exit && exit < intake) throw new BadRequestException('La fecha de salida no puede ser anterior a la fecha de ingreso.');
  }

  private assertYear(year: number): void {
    const max = new Date().getFullYear() + 1;
    if (year < 1900 || year > max) throw new BadRequestException(`El ano del vehiculo debe estar entre 1900 y ${max}.`);
  }

  private date(value: string): Date {
    try { return dateOnlyToTimestamp(value, this.timeZone); } catch { throw new BadRequestException('Fecha de ingreso invalida.'); }
  }
}
