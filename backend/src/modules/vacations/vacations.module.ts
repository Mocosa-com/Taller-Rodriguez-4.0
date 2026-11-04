import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Injectable, Module, NotFoundException, Param, Patch, Post, UnprocessableEntityException } from '@nestjs/common';
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { AuditService } from '../../common/audit/audit.service';
import { CurrentUser, Roles } from '../../common/auth/auth.decorator';
import { AuthUser, ROLE_GROUPS } from '../../common/auth/auth.types';
import { PrismaService } from '../../common/database/prisma.service';
import { inclusiveDays, parseDateOnly } from '../../common/utils/dates';
import { UuidParamPipe } from '../../common/utils/uuid-param.pipe';
import { IsDateOnly, IsUuid, Trim } from '../../common/utils/validation';

const STATUSES = ['PENDIENTE', 'APROBADO', 'GOZADO', 'RECHAZADO'] as const;
type VacationStatus = (typeof STATUSES)[number];

class VacationDto {
  @IsUuid() employeeId!: string;
  @IsDateOnly() startsOn!: string;
  @IsDateOnly() endsOn!: string;
  @Trim() @IsString() @MinLength(2) @MaxLength(50) type!: string;
  @IsOptional() @IsIn(STATUSES) status?: VacationStatus;
  @IsOptional() @Trim() @IsString() @MaxLength(1000) comments?: string;
}
class VacationStatusDto { @IsIn(STATUSES) status!: VacationStatus; }

@Injectable()
export class VacationsService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  list() { return this.prisma.vacation.findMany({ orderBy: { startsOn: 'desc' }, take: 2000, include: { employee: { select: { id: true, name: true } } } }); }

  async create(actor: AuthUser, dto: VacationDto) {
    let startsOn: Date, endsOn: Date;
    try { startsOn = parseDateOnly(dto.startsOn); endsOn = parseDateOnly(dto.endsOn); } catch { throw new BadRequestException('Fechas invalidas.'); }
    if (endsOn < startsOn) throw new BadRequestException('La fecha final no puede ser anterior a la de inicio.');
    const totalDays = inclusiveDays(startsOn, endsOn);
    if (totalDays > 366) throw new BadRequestException('El periodo no puede superar un ano.');
    const employee = await this.prisma.user.findUnique({ where: { id: dto.employeeId }, select: { active: true } });
    if (!employee?.active) throw new UnprocessableEntityException('Empleado no encontrado.');
    const status = dto.status ?? 'PENDIENTE';
    const vacation = await this.prisma.vacation.create({
      data: { employeeId: dto.employeeId, startsOn, endsOn, type: dto.type, status, comments: dto.comments ?? '', totalDays, approvedById: status === 'APROBADO' ? actor.id : null },
      include: { employee: { select: { id: true, name: true } } },
    });
    await this.audit.log({ actorId: actor.id, action: 'VACACION_REGISTRADA', entity: 'Vacation', entityId: vacation.id, after: { employeeId: dto.employeeId, totalDays, status } });
    return vacation;
  }

  async setStatus(actor: AuthUser, id: string, status: VacationStatus) {
    const before = await this.find(id);
    const vacation = await this.prisma.vacation.update({ where: { id }, data: { status, approvedById: status === 'APROBADO' ? actor.id : before.approvedById }, include: { employee: { select: { id: true, name: true } } } });
    await this.audit.log({ actorId: actor.id, action: 'VACACION_ESTADO', entity: 'Vacation', entityId: id, before: { status: before.status }, after: { status } });
    return vacation;
  }

  async remove(actor: AuthUser, id: string): Promise<void> {
    const before = await this.find(id);
    await this.prisma.vacation.delete({ where: { id } });
    await this.audit.log({ actorId: actor.id, action: 'VACACION_ELIMINADA', entity: 'Vacation', entityId: id, before: { employeeId: before.employeeId, startsOn: before.startsOn, endsOn: before.endsOn, status: before.status } });
  }

  private async find(id: string) {
    const vacation = await this.prisma.vacation.findUnique({ where: { id } });
    if (!vacation) throw new NotFoundException('Registro de vacaciones no encontrado');
    return vacation;
  }
}

@Controller('vacations')
@Roles(...ROLE_GROUPS.MANAGEMENT)
export class VacationsController {
  constructor(private readonly service: VacationsService) {}
  @Get() list() { return this.service.list(); }
  @Post() create(@CurrentUser() user: AuthUser, @Body() body: VacationDto) { return this.service.create(user, body); }
  @Patch(':id/status') status(@CurrentUser() user: AuthUser, @Param('id', UuidParamPipe) id: string, @Body() body: VacationStatusDto) { return this.service.setStatus(user, id, body.status); }
  @Delete(':id') @HttpCode(204) remove(@CurrentUser() user: AuthUser, @Param('id', UuidParamPipe) id: string) { return this.service.remove(user, id); }
}

@Module({ controllers: [VacationsController], providers: [VacationsService] })
export class VacationsModule {}
