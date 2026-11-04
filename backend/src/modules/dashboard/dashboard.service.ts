import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/database/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async summary() {
    const [customers, activeVehicles, lowStock, invoices, activeShift] = await Promise.all([
      this.prisma.customer.count({ where: { active: true } }),
      this.prisma.vehicle.count({ where: { status: { not: 'ENTREGADO' } } }),
      // Compara contra el minimo configurado de cada producto (no contra un numero fijo).
      this.prisma.$queryRaw<{ count: bigint }[]>(Prisma.sql`SELECT COUNT(*)::bigint AS count FROM "Product" WHERE "active" = true AND "type" = 'PRODUCTO' AND "stock" <= "minimumStock"`),
      this.prisma.invoice.aggregate({ where: { status: 'ACTIVA' }, _sum: { total: true }, _count: true }),
      this.prisma.cashShift.findFirst({ where: { status: 'ABIERTA' }, select: { id: true } }),
    ]);
    return { customers, activeVehicles, lowStockProducts: Number(lowStock[0]?.count ?? 0), activeInvoices: invoices._count, sales: invoices._sum.total ?? 0, cashOpen: Boolean(activeShift) };
  }
}
