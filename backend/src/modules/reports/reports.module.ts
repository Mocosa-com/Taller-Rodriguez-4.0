import { BadRequestException, Body, Controller, Delete, ForbiddenException, Get, HttpCode, Injectable, Module, NotFoundException, Param, Post, UnprocessableEntityException } from '@nestjs/common';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { AuditService } from '../../common/audit/audit.service';
import { CurrentUser, Roles } from '../../common/auth/auth.decorator';
import { AuthUser, ROLE_GROUPS } from '../../common/auth/auth.types';
import { PrismaService } from '../../common/database/prisma.service';
import { UuidParamPipe } from '../../common/utils/uuid-param.pipe';
import { IsUuid, Trim } from '../../common/utils/validation';

class ReportDto {
  /** Empleado reportado. Excluyente con customerId. */
  @IsOptional() @IsUuid() employeeId?: string;
  /** Cliente reportado; el reporte queda a nombre de quien lo registra. */
  @IsOptional() @IsUuid() customerId?: string;
  @Trim() @IsString() @MinLength(2) @MaxLength(50) type!: string;
  @IsOptional() @Trim() @IsString() @MaxLength(255) summary?: string;
  @Trim() @IsString() @MinLength(1) @MaxLength(5000) notes!: string;
}

const REPORT_INCLUDE = { employee: { select: { id: true, name: true } }, customer: { select: { id: true, name: true } }, createdBy: { select: { id: true, name: true } } } as const;

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  list() { return this.prisma.employeeReport.findMany({ orderBy: { createdAt: 'desc' }, take: 5000, include: REPORT_INCLUDE }); }

  async create(actor: AuthUser, dto: ReportDto) {
    if (Boolean(dto.employeeId) === Boolean(dto.customerId)) throw new BadRequestException('Indique un empleado o un cliente para el reporte.');
    if (dto.employeeId) {
      // Solo gerencia registra reportes de personal; cualquier rol puede reportar incidencias de clientes.
      if (!(ROLE_GROUPS.MANAGEMENT as readonly string[]).includes(actor.role)) throw new ForbiddenException('Solo gerencia puede reportar empleados.');
      const employee = await this.prisma.user.findUnique({ where: { id: dto.employeeId }, select: { active: true, name: true } });
      if (!employee?.active) throw new UnprocessableEntityException('Empleado no encontrado.');
    }
    let summary = dto.summary;
    if (dto.customerId) {
      const customer = await this.prisma.customer.findUnique({ where: { id: dto.customerId }, select: { active: true, name: true } });
      if (!customer?.active) throw new UnprocessableEntityException('Cliente no encontrado.');
      summary ??= `Reporte de cliente: ${customer.name}`;
    }
    return this.prisma.employeeReport.create({
      data: { employeeId: dto.employeeId ?? actor.id, customerId: dto.customerId ?? null, createdById: actor.id, type: dto.type, summary: (summary ?? dto.type).slice(0, 255), notes: dto.notes },
      include: REPORT_INCLUDE,
    });
  }

  async remove(actor: AuthUser, id: string): Promise<void> {
    const report = await this.prisma.employeeReport.findUnique({ where: { id } });
    if (!report) throw new NotFoundException('Reporte no encontrado');
    await this.prisma.employeeReport.delete({ where: { id } });
    await this.audit.log({ actorId: actor.id, action: 'REPORTE_ELIMINADO', entity: 'EmployeeReport', entityId: id, before: { type: report.type, summary: report.summary, notes: report.notes } });
  }
}

@Controller('reports')
export class ReportsController {
  constructor(private readonly service: ReportsService) {}
  @Get() @Roles(...ROLE_GROUPS.MANAGEMENT) list() { return this.service.list(); }
  @Post() create(@CurrentUser() user: AuthUser, @Body() body: ReportDto) { return this.service.create(user, body); }
  @Delete(':id') @HttpCode(204) @Roles(...ROLE_GROUPS.MANAGEMENT) remove(@CurrentUser() user: AuthUser, @Param('id', UuidParamPipe) id: string) { return this.service.remove(user, id); }
}

@Module({ controllers: [ReportsController], providers: [ReportsService] })
export class ReportsModule {}
