import { BadRequestException, ConflictException, Injectable, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { Prisma, ProductType } from '@prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { AuthUser } from '../../common/auth/auth.types';
import { PrismaService } from '../../common/database/prisma.service';
import { Decimal } from '../../common/utils/money';
import type { ProductDto } from './products.controller';

const WITH_SUPPLIER = { supplier: { select: { id: true, name: true } } } as const;

@Injectable()
export class ProductsService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  async list(search?: string, lowStock = false) {
    const term = search?.trim();
    const products = await this.prisma.product.findMany({ where: { active: true, ...(term ? { OR: [{ name: { contains: term, mode: 'insensitive' } }, { sku: { contains: term, mode: 'insensitive' } }] } : {}) }, include: WITH_SUPPLIER, orderBy: { name: 'asc' } });
    return lowStock ? products.filter((product) => product.type === ProductType.PRODUCTO && product.stock.lte(product.minimumStock)) : products;
  }

  async create(actor: AuthUser, dto: ProductDto) {
    const { initialStock, supplierId, confirmBelowCost, ...data } = dto;
    if (supplierId) await this.assertSupplier(supplierId);
    this.assertPrice(data.salePrice, data.purchasePrice, confirmBelowCost);
    if (data.type === ProductType.PRODUCTO && initialStock !== undefined && !Number.isInteger(initialStock)) throw new BadRequestException('El stock inicial debe ser un numero entero.');
    const stock = data.type === ProductType.PRODUCTO ? initialStock ?? 0 : 0;
    return this.prisma.$transaction(async (tx) => {
      const product = await tx.product.create({ data: { ...data, sku: data.sku.toUpperCase(), supplierId: supplierId ?? null, stock, minimumStock: data.type === ProductType.SERVICIO ? 0 : data.minimumStock, maximumStock: data.type === ProductType.SERVICIO ? 0 : data.maximumStock }, include: WITH_SUPPLIER });
      if (stock > 0) await tx.inventoryMovement.create({ data: { productId: product.id, performedById: actor.id, quantity: stock, movementType: 'ENTRADA', reason: 'Stock inicial' } });
      await this.audit.log({ actorId: actor.id, action: 'PRODUCTO_CREADO', entity: 'Product', entityId: product.id, after: { sku: product.sku, salePrice: product.salePrice, stock } }, tx);
      return product;
    });
  }

  async find(id: string) {
    const item = await this.prisma.product.findUnique({ where: { id }, include: WITH_SUPPLIER });
    if (!item) throw new NotFoundException('Producto no encontrado');
    return item;
  }

  async update(actor: AuthUser, id: string, dto: Partial<Omit<ProductDto, 'initialStock'>>) {
    const before = await this.find(id);
    if (!before.active) throw new NotFoundException('Producto no encontrado');
    if (dto.supplierId) await this.assertSupplier(dto.supplierId);
    if (dto.type === ProductType.SERVICIO && before.type === ProductType.PRODUCTO && before.stock.gt(0)) {
      throw new UnprocessableEntityException('No puede convertir en servicio un producto con existencias; retire primero su stock.');
    }
    const { confirmBelowCost, ...fields } = dto;
    if (fields.salePrice !== undefined || fields.purchasePrice !== undefined) {
      this.assertPrice(fields.salePrice ?? before.salePrice.toNumber(), fields.purchasePrice ?? before.purchasePrice.toNumber(), confirmBelowCost);
    }
    const data: Prisma.ProductUncheckedUpdateInput = { ...fields, sku: fields.sku?.toUpperCase() };
    const updated = await this.prisma.product.update({ where: { id }, data, include: WITH_SUPPLIER });
    if (!before.salePrice.eq(updated.salePrice) || !before.purchasePrice.eq(updated.purchasePrice)) {
      await this.audit.log({ actorId: actor.id, action: 'PRECIO_CAMBIADO', entity: 'Product', entityId: id, before: { salePrice: before.salePrice, purchasePrice: before.purchasePrice }, after: { salePrice: updated.salePrice, purchasePrice: updated.purchasePrice } });
    }
    return updated;
  }

  /** Baja logica: los productos usados en facturas nunca se borran. */
  async remove(actor: AuthUser, id: string): Promise<void> {
    const before = await this.find(id);
    await this.prisma.product.update({ where: { id }, data: { active: false } });
    await this.audit.log({ actorId: actor.id, action: 'PRODUCTO_DESACTIVADO', entity: 'Product', entityId: id, before: { sku: before.sku, stock: before.stock } });
  }

  async adjustStock(productId: string, quantity: number, userId: string, reason: string) {
    const product = await this.find(productId);
    if (!product.active) throw new NotFoundException('Producto no encontrado');
    if (product.type === ProductType.SERVICIO) throw new BadRequestException('Los servicios no manejan inventario.');
    if (!Number.isInteger(quantity)) throw new BadRequestException('La cantidad debe ser un numero entero de unidades.');
    const delta = new Decimal(quantity);
    return this.prisma.$transaction(async (tx) => {
      // Actualizacion condicional y atomica: dos salidas simultaneas no pueden dejar stock negativo.
      const result = delta.isNegative()
        ? await tx.product.updateMany({ where: { id: productId, stock: { gte: delta.neg() } }, data: { stock: { decrement: delta.neg() } } })
        : await tx.product.updateMany({ where: { id: productId }, data: { stock: { increment: delta } } });
      if (result.count === 0) throw new ConflictException('No hay existencias suficientes para esa salida.');
      await tx.inventoryMovement.create({ data: { productId, performedById: userId, quantity: delta, movementType: delta.isNegative() ? 'SALIDA' : 'ENTRADA', reason } });
      await this.audit.log({ actorId: userId, action: 'AJUSTE_INVENTARIO', entity: 'Product', entityId: productId, after: { quantity: delta, reason } }, tx);
      return tx.product.findUniqueOrThrow({ where: { id: productId }, include: WITH_SUPPLIER });
    });
  }

  /** Vender bajo el costo genera perdida: solo se permite si el usuario lo confirma expresamente. */
  private assertPrice(salePrice: number, purchasePrice: number, confirmed?: boolean): void {
    if (salePrice < purchasePrice && !confirmed) {
      throw new UnprocessableEntityException(`El precio de venta (${salePrice.toFixed(2)}) es menor al costo (${purchasePrice.toFixed(2)}). Confirme si desea venderlo con perdida.`);
    }
  }

  private async assertSupplier(id: string): Promise<void> {
    const supplier = await this.prisma.supplier.findUnique({ where: { id }, select: { active: true } });
    if (!supplier?.active) throw new UnprocessableEntityException('El proveedor seleccionado no existe.');
  }
}
