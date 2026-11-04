import { Body, ConflictException, Controller, Get, HttpCode, Injectable, Module, NotFoundException, Param, Patch, Post, Query, UnprocessableEntityException } from '@nestjs/common';
import { PartialType } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { AuditService } from '../../common/audit/audit.service';
import { CurrentUser, Roles } from '../../common/auth/auth.decorator';
import { AuthUser, ROLE_GROUPS } from '../../common/auth/auth.types';
import { PrismaService } from '../../common/database/prisma.service';
import { UuidParamPipe } from '../../common/utils/uuid-param.pipe';
import { IsUuid, Trim, UUID_PATTERN } from '../../common/utils/validation';

class PaymentFieldsDto {
  @Trim() @IsString() @MinLength(2) @MaxLength(30) period!: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(9_999_999) amount!: number;
  @IsOptional() @Trim() @IsString() @MaxLength(1000) detail?: string;
}

class SalaryPaymentDto extends PaymentFieldsDto {
  @IsUuid() employeeId!: string;
}

class UpdateSalaryPaymentDto extends PartialType(PaymentFieldsDto) {}

class AnnulSalaryPaymentDto {
  @Trim() @IsString() @MinLength(3) @MaxLength(255) reason!: string;
}

const PAYMENT_INCLUDE = { paidBy: { select: { id: true, name: true } }, annulledBy: { select: { id: true, name: true } } } as const;

@Injectable()
export class PayrollService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  list(employeeId?: string) {
    return this.prisma.salaryPayment.findMany({ where: employeeId ? { employeeId } : undefined, orderBy: { paidAt: 'desc' }, take: 2000, include: PAYMENT_INCLUDE });
  }

  async create(actor: AuthUser, dto: SalaryPaymentDto) {
    const employee = await this.prisma.user.findUnique({ where: { id: dto.employeeId }, select: { active: true, commissionPercent: true } });
    if (!employee?.active) throw new UnprocessableEntityException('Empleado no encontrado.');
    const payment = await this.prisma.salaryPayment.create({ data: { employeeId: dto.employeeId, paidById: actor.id, period: dto.period, amount: dto.amount, commissionPercent: employee.commissionPercent, detail: dto.detail ?? '' }, include: PAYMENT_INCLUDE });
    await this.audit.log({ actorId: actor.id, action: 'SUELDO_PAGADO', entity: 'SalaryPayment', entityId: payment.id, after: { employeeId: dto.employeeId, amount: payment.amount, period: payment.period } });
    return payment;
  }

  /** Corrige un pago capturado con datos erroneos. Un pago anulado ya no se puede modificar. */
  async update(actor: AuthUser, id: string, dto: UpdateSalaryPaymentDto) {
    const current = await this.findOrFail(id);
    const data = { period: dto.period, amount: dto.amount, detail: dto.detail };
    // El update es condicional: si otro usuario lo anulo entre la lectura y la escritura, no se modifica.
    const { count } = await this.prisma.salaryPayment.updateMany({ where: { id, annulledAt: null }, data });
    if (count === 0) throw new ConflictException('El pago esta anulado y no se puede editar.');
    const saved = await this.prisma.salaryPayment.findUniqueOrThrow({ where: { id }, include: PAYMENT_INCLUDE });
    await this.audit.log({
      actorId: actor.id, action: 'SUELDO_EDITADO', entity: 'SalaryPayment', entityId: id,
      before: { period: current.period, amount: current.amount, detail: current.detail },
      after: { period: saved.period, amount: saved.amount, detail: saved.detail },
    });
    return saved;
  }

  async annul(actor: AuthUser, id: string, reason: string) {
    const current = await this.findOrFail(id);
    const { count } = await this.prisma.salaryPayment.updateMany({ where: { id, annulledAt: null }, data: { annulledAt: new Date(), annulledById: actor.id, annulReason: reason } });
    if (count === 0) throw new ConflictException('El pago ya estaba anulado.');
    await this.audit.log({ actorId: actor.id, action: 'SUELDO_ANULADO', entity: 'SalaryPayment', entityId: id, before: { employeeId: current.employeeId, amount: current.amount, period: current.period }, after: { reason } });
    return this.prisma.salaryPayment.findUniqueOrThrow({ where: { id }, include: PAYMENT_INCLUDE });
  }

  private async findOrFail(id: string) {
    const payment = await this.prisma.salaryPayment.findUnique({ where: { id } });
    if (!payment) throw new NotFoundException('Pago no encontrado');
    return payment;
  }
}

@Controller('salary-payments')
@Roles(...ROLE_GROUPS.MANAGEMENT)
export class PayrollController {
  constructor(private readonly service: PayrollService) {}
  @Get() list(@Query('employeeId') employeeId?: string) { return this.service.list(employeeId && UUID_PATTERN.test(employeeId) ? employeeId : undefined); }
  @Post() create(@CurrentUser() user: AuthUser, @Body() body: SalaryPaymentDto) { return this.service.create(user, body); }
  @Patch(':id') update(@CurrentUser() user: AuthUser, @Param('id', UuidParamPipe) id: string, @Body() body: UpdateSalaryPaymentDto) { return this.service.update(user, id, body); }
  @Post(':id/annul') @HttpCode(200) annul(@CurrentUser() user: AuthUser, @Param('id', UuidParamPipe) id: string, @Body() body: AnnulSalaryPaymentDto) { return this.service.annul(user, id, body.reason); }
}

@Module({ controllers: [PayrollController], providers: [PayrollService] })
export class PayrollModule {}
