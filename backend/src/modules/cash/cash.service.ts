import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InvoiceStatus, Prisma, ShiftStatus } from '@prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { AuthUser } from '../../common/auth/auth.types';
import { PrismaService } from '../../common/database/prisma.service';

const SHIFT_INCLUDE = {
  responsible: { select: { id: true, name: true } },
  _count: { select: { invoices: { where: { status: InvoiceStatus.ACTIVA } } } },
} satisfies Prisma.CashShiftInclude;

@Injectable()
export class CashService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  active() { return this.prisma.cashShift.findFirst({ where: { status: ShiftStatus.ABIERTA }, include: SHIFT_INCLUDE }); }

  list() { return this.prisma.cashShift.findMany({ orderBy: { openedAt: 'desc' }, take: 365, include: SHIFT_INCLUDE }); }

  async open(actor: AuthUser, openingAmount: number) {
    if (await this.prisma.cashShift.findFirst({ where: { status: ShiftStatus.ABIERTA }, select: { id: true } })) throw new ConflictException('Ya existe una caja abierta.');
    // Si dos usuarios abren a la vez, el indice unico parcial rechaza al segundo (409).
    const shift = await this.prisma.$transaction(async (tx) => {
      const last = await tx.cashShift.aggregate({ _max: { shiftNumber: true } });
      const created = await tx.cashShift.create({ data: { shiftNumber: (last._max.shiftNumber ?? 0) + 1, responsibleId: actor.id, openingAmount, expectedAmount: openingAmount }, include: SHIFT_INCLUDE });
      await this.audit.log({ actorId: actor.id, action: 'CAJA_ABIERTA', entity: 'CashShift', entityId: created.id, after: { shiftNumber: created.shiftNumber, openingAmount } }, tx);
      return created;
    });
    return shift;
  }

  async close(actor: AuthUser, id: string, countedAmount: number, notes?: string) {
    const shift = await this.prisma.cashShift.findUnique({ where: { id } });
    if (!shift) throw new NotFoundException('Turno no encontrado');
    return this.prisma.$transaction(async (tx) => {
      // Cierre condicional: evita doble cierre y espera a que terminen las facturas en curso.
      const result = await tx.cashShift.updateMany({ where: { id, status: ShiftStatus.ABIERTA }, data: { status: ShiftStatus.CERRADA, countedAmount, closedAt: new Date(), notes: notes ?? '' } });
      if (result.count === 0) throw new ConflictException('El turno ya esta cerrado.');
      const closed = await tx.cashShift.findUniqueOrThrow({ where: { id }, include: SHIFT_INCLUDE });
      await this.audit.log({ actorId: actor.id, action: 'CAJA_CERRADA', entity: 'CashShift', entityId: id, after: { expectedAmount: closed.expectedAmount, countedAmount, difference: closed.countedAmount?.sub(closed.expectedAmount) } }, tx);
      return closed;
    });
  }
}
