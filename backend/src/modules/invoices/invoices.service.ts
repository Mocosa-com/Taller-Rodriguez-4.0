import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InvoiceStatus, InvoiceType, Prisma, ProductType, ShiftStatus } from '@prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { AuthUser, maxManualDiscount } from '../../common/auth/auth.types';
import { PrismaService } from '../../common/database/prisma.service';
import { dateOnly, startOfDayIn, todayIn } from '../../common/utils/dates';
import { Decimal, toCents, ZERO } from '../../common/utils/money';
import type { InvoiceDto } from './invoices.controller';

const INVOICE_INCLUDE = {
  customer: { select: { id: true, name: true, nit: true, nrc: true } },
  vehicle: { select: { id: true, plate: true, make: true, model: true } },
  issuedBy: { select: { id: true, name: true } },
  items: true,
} satisfies Prisma.InvoiceInclude;

export interface InvoiceTotals { subtotal: Decimal; discount: Decimal; total: Decimal; taxableBase: Decimal; tax: Decimal; }

/**
 * Calculo fiscal del servidor (precios con IVA incluido). Es la unica fuente de verdad;
 * el frontend solo replica la formula para mostrar una vista previa.
 */
export function computeTotals(lines: { productId: string; lineTotal: Decimal }[], ivaRate: Decimal, discountPercent: Decimal, discountProductId?: string | null): InvoiceTotals {
  const subtotal = lines.reduce((sum, line) => sum.add(line.lineTotal), ZERO);
  const eligible = discountProductId ? lines.filter((line) => line.productId === discountProductId).reduce((sum, line) => sum.add(line.lineTotal), ZERO) : subtotal;
  const discount = toCents(eligible.mul(discountPercent).div(100));
  const total = subtotal.sub(discount);
  const taxableBase = toCents(total.div(new Decimal(1).add(ivaRate)));
  return { subtotal, discount, total, taxableBase, tax: total.sub(taxableBase) };
}

@Injectable()
export class InvoicesService {
  private readonly ivaRate: Decimal;
  private readonly timeZone: string;
  private readonly frontDeskMaxDiscount: number;

  constructor(private readonly prisma: PrismaService, config: ConfigService, private readonly audit: AuditService) {
    this.frontDeskMaxDiscount = Number(config.get<string>('MAX_FRONTDESK_DISCOUNT_PERCENT', '15'));
    this.ivaRate = new Decimal(config.get<string>('IVA_RATE', '0.13'));
    this.timeZone = config.get<string>('APP_TIMEZONE', 'America/El_Salvador');
  }

  list(from?: string, to?: string) {
    const issuedAt: Prisma.DateTimeFilter = {};
    try {
      if (from) issuedAt.gte = startOfDayIn(from, this.timeZone);
      if (to) issuedAt.lt = new Date(startOfDayIn(to, this.timeZone).getTime() + 86_400_000);
    } catch {
      throw new BadRequestException('Rango de fechas invalido.');
    }
    return this.prisma.invoice.findMany({ where: from || to ? { issuedAt } : undefined, orderBy: { issuedAt: 'desc' }, take: 20_000, include: INVOICE_INCLUDE });
  }

  async find(id: string) {
    const invoice = await this.prisma.invoice.findUnique({ where: { id }, include: INVOICE_INCLUDE });
    if (!invoice) throw new NotFoundException('Factura no encontrada');
    return invoice;
  }

  async create(actor: AuthUser, input: InvoiceDto) {
    if (Boolean(input.customerId) === Boolean(input.customerName)) throw new BadRequestException('Seleccione un cliente registrado o escriba el nombre del cliente.');
    if (input.offerId && input.manualDiscountPercent) throw new BadRequestException('Use una oferta o un descuento manual, no ambos.');
    const maxDiscount = maxManualDiscount(actor.role, this.frontDeskMaxDiscount);
    if ((input.manualDiscountPercent ?? 0) > maxDiscount) {
      throw new ForbiddenException(`Su cargo permite un descuento manual de hasta ${maxDiscount}%. Un descuento mayor debe aplicarlo un Administrador.`);
    }
    const quantities = this.mergeItems(input.items);

    const invoice = await this.prisma.$transaction(async (tx) => {
      const shift = await tx.cashShift.findFirst({ where: { status: ShiftStatus.ABIERTA } });
      if (!shift) throw new ConflictException('Debe abrir caja antes de facturar.');

      let customer = null;
      if (input.customerId) {
        customer = await tx.customer.findUnique({ where: { id: input.customerId } });
        if (!customer?.active) throw new UnprocessableEntityException('Cliente no encontrado.');
        if (input.type === InvoiceType.CREDITO_FISCAL && (!customer.nrc || !customer.nit)) {
          throw new UnprocessableEntityException('Para emitir Credito Fiscal el cliente debe tener NIT y NRC registrados.');
        }
      } else if (input.type === InvoiceType.CREDITO_FISCAL) {
        throw new UnprocessableEntityException('El Credito Fiscal requiere un cliente registrado con NIT y NRC.');
      } else if (input.vehicleId) {
        throw new UnprocessableEntityException('Para asociar un vehiculo seleccione el cliente registrado.');
      }
      if (input.vehicleId && customer) {
        const vehicle = await tx.vehicle.findUnique({ where: { id: input.vehicleId }, select: { customerId: true } });
        if (!vehicle || vehicle.customerId !== customer.id) throw new UnprocessableEntityException('El vehiculo no pertenece al cliente seleccionado.');
      }

      const products = await tx.product.findMany({ where: { id: { in: [...quantities.keys()] } } });
      const byId = new Map(products.map((product) => [product.id, product]));
      const lines = [...quantities.entries()].map(([productId, quantity]) => {
        const product = byId.get(productId);
        if (!product?.active) throw new UnprocessableEntityException('Uno de los productos ya no existe en el catalogo.');
        if (product.type === ProductType.PRODUCTO && !quantity.isInteger()) throw new UnprocessableEntityException(`La cantidad de ${product.name} debe ser un numero entero.`);
        return { product, productId, quantity, unitPrice: product.salePrice, lineTotal: toCents(product.salePrice.mul(quantity)) };
      });

      let discountPercent = new Decimal(input.manualDiscountPercent ?? 0);
      let offer = null;
      if (input.offerId) {
        offer = await tx.offer.findUnique({ where: { id: input.offerId } });
        const today = todayIn(this.timeZone);
        if (!offer || !offer.active || offer.archived || dateOnly(offer.startsAt) > today || dateOnly(offer.endsAt) < today) throw new UnprocessableEntityException('La oferta seleccionada no esta vigente.');
        if (offer.productId && !quantities.has(offer.productId)) throw new UnprocessableEntityException('La oferta aplica a un producto que no esta en la factura.');
        discountPercent = offer.discountPercent;
      }
      const totals = computeTotals(lines, this.ivaRate, discountPercent, offer?.productId);

      // Correlativo desde una secuencia de PostgreSQL: unico aun con facturacion simultanea.
      const [{ value }] = await tx.$queryRaw<{ value: bigint }[]>`SELECT nextval('invoice_code_seq') AS value`;
      const code = `FAC-${value.toString().padStart(6, '0')}`;

      const created = await tx.invoice.create({
        data: {
          code, customerId: customer?.id ?? null, customerName: customer?.name ?? input.customerName!, vehicleId: input.vehicleId ?? null, shiftId: shift.id, issuedById: actor.id, type: input.type,
          ...totals, manualDiscountPercent: offer ? 0 : discountPercent, offerId: offer?.id ?? null,
          items: { create: lines.map((line) => ({ productId: line.productId, description: line.product.name, itemType: line.product.type, quantity: line.quantity, unitPrice: line.unitPrice, lineTotal: line.lineTotal })) },
        },
      });

      for (const line of lines) {
        if (line.product.type !== ProductType.PRODUCTO) continue;
        // Descuento de stock atomico y condicional: nunca deja inventario negativo.
        const updated = await tx.product.updateMany({ where: { id: line.productId, stock: { gte: line.quantity } }, data: { stock: { decrement: line.quantity } } });
        if (updated.count === 0) throw new ConflictException(`Stock insuficiente para ${line.product.sku} (${line.product.name}).`);
        await tx.inventoryMovement.create({ data: { productId: line.productId, invoiceId: created.id, performedById: actor.id, quantity: line.quantity.neg(), movementType: 'VENTA', reason: `Factura ${code}` } });
      }

      // Si la caja se cerro mientras se facturaba, se revierte todo.
      const cash = await tx.cashShift.updateMany({ where: { id: shift.id, status: ShiftStatus.ABIERTA }, data: { expectedAmount: { increment: totals.total } } });
      if (cash.count === 0) throw new ConflictException('La caja se cerro durante la facturacion; abra caja e intente de nuevo.');

      await this.audit.log({ actorId: actor.id, action: 'FACTURA_EMITIDA', entity: 'Invoice', entityId: created.id, after: { code, total: totals.total, shiftId: shift.id } }, tx);
      return created;
    }, { timeout: 15_000 });

    return this.find(invoice.id);
  }

  /** Anulacion idempotente: revierte inventario y, si el turno sigue abierto, el efectivo esperado. */
  async annul(id: string, actor: AuthUser, reason: string) {
    await this.prisma.$transaction(async (tx) => {
      const invoice = await tx.invoice.findUnique({ where: { id }, include: { items: true, shift: { select: { status: true } } } });
      if (!invoice) throw new NotFoundException('Factura no encontrada');
      const changed = await tx.invoice.updateMany({ where: { id, status: InvoiceStatus.ACTIVA }, data: { status: InvoiceStatus.ANULADA, annulledAt: new Date(), annulledById: actor.id, annulmentReason: reason } });
      if (changed.count === 0) return; // Ya estaba anulada: no se revierte dos veces.

      for (const item of invoice.items) {
        if (item.itemType !== ProductType.PRODUCTO) continue;
        await tx.product.update({ where: { id: item.productId }, data: { stock: { increment: item.quantity } } });
        await tx.inventoryMovement.create({ data: { productId: item.productId, invoiceId: invoice.id, performedById: actor.id, quantity: item.quantity, movementType: 'REVERSA', reason: `Anulacion ${invoice.code}: ${reason}`.slice(0, 500) } });
      }
      const cash = await tx.cashShift.updateMany({ where: { id: invoice.shiftId, status: ShiftStatus.ABIERTA }, data: { expectedAmount: { decrement: invoice.total } } });
      await this.audit.log({ actorId: actor.id, action: 'FACTURA_ANULADA', entity: 'Invoice', entityId: id, before: { status: invoice.status, total: invoice.total }, after: { reason, cashAdjusted: cash.count > 0 } }, tx);
    }, { timeout: 15_000 });
    return this.find(id);
  }

  /** Une lineas repetidas del mismo producto para validar stock sobre la cantidad total. */
  private mergeItems(items: InvoiceDto['items']): Map<string, Decimal> {
    const merged = new Map<string, Decimal>();
    for (const item of items) {
      const id = item.productId.toLowerCase();
      merged.set(id, (merged.get(id) ?? ZERO).add(new Decimal(item.quantity)));
    }
    return merged;
  }
}
