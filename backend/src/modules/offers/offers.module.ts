import { BadRequestException, Body, Controller, Delete, Get, HttpCode, Injectable, Module, NotFoundException, Param, Patch, Post, UnprocessableEntityException } from '@nestjs/common';
import { PartialType } from '@nestjs/swagger';
import { IsBoolean, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { AuditService } from '../../common/audit/audit.service';
import { CurrentUser, Roles } from '../../common/auth/auth.decorator';
import { AuthUser, ROLE_GROUPS } from '../../common/auth/auth.types';
import { PrismaService } from '../../common/database/prisma.service';
import { dateOnly, parseDateOnly } from '../../common/utils/dates';
import { UuidParamPipe } from '../../common/utils/uuid-param.pipe';
import { IsDateOnly, IsUuid, Trim, TrimToNull } from '../../common/utils/validation';

class OfferDto {
  @Trim() @IsString() @MinLength(2) @MaxLength(150) name!: string;
  @IsOptional() @Trim() @IsString() @MaxLength(1000) description?: string;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(100) discountPercent!: number;
  @IsOptional() @TrimToNull() @ValidateIf((_o, v) => v !== null) @IsUuid() productId?: string | null;
  @IsDateOnly() startsAt!: string;
  @IsDateOnly() endsAt!: string;
}
/** Edicion parcial: cualquier campo de la oferta y/o su activacion manual. */
class UpdateOfferDto extends PartialType(OfferDto) {
  @IsOptional() @IsBoolean() active?: boolean;
}

@Injectable()
export class OffersService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  list() { return this.prisma.offer.findMany({ where: { archived: false }, orderBy: [{ active: 'desc' }, { endsAt: 'desc' }] }); }

  async create(actor: AuthUser, dto: OfferDto) {
    const { startsAt, endsAt } = this.parseRange(dto.startsAt, dto.endsAt);
    if (dto.productId) await this.assertProduct(dto.productId);
    const offer = await this.prisma.offer.create({ data: { name: dto.name, description: dto.description ?? '', discountPercent: dto.discountPercent, productId: dto.productId ?? null, startsAt, endsAt } });
    await this.audit.log({ actorId: actor.id, action: 'OFERTA_CREADA', entity: 'Offer', entityId: offer.id, after: { name: offer.name, discountPercent: offer.discountPercent } });
    return offer;
  }

  /**
   * Edita la oferta. Las facturas ya emitidas guardan su propio monto de descuento,
   * asi que cambiar el porcentaje o las fechas no altera ventas anteriores.
   */
  async update(actor: AuthUser, id: string, dto: UpdateOfferDto) {
    const before = await this.find(id);
    const { startsAt, endsAt } = this.parseRange(dto.startsAt ?? dateOnly(before.startsAt), dto.endsAt ?? dateOnly(before.endsAt));
    if (dto.productId && dto.productId !== before.productId) await this.assertProduct(dto.productId);
    const offer = await this.prisma.offer.update({
      where: { id },
      data: { name: dto.name, description: dto.description, discountPercent: dto.discountPercent, productId: dto.productId, active: dto.active, startsAt, endsAt },
    });
    const onlyToggle = Object.keys(dto).every((key) => key === 'active');
    await this.audit.log({
      actorId: actor.id, entity: 'Offer', entityId: id,
      action: onlyToggle ? (offer.active ? 'OFERTA_ACTIVADA' : 'OFERTA_DESACTIVADA') : 'OFERTA_EDITADA',
      before: { name: before.name, discountPercent: before.discountPercent, productId: before.productId, startsAt: dateOnly(before.startsAt), endsAt: dateOnly(before.endsAt), active: before.active },
      after: { name: offer.name, discountPercent: offer.discountPercent, productId: offer.productId, startsAt: dateOnly(offer.startsAt), endsAt: dateOnly(offer.endsAt), active: offer.active },
    });
    return offer;
  }

  /** Se archiva en vez de borrar para no romper las facturas que la usaron. */
  async remove(actor: AuthUser, id: string): Promise<void> {
    await this.find(id);
    await this.prisma.offer.update({ where: { id }, data: { archived: true, active: false } });
    await this.audit.log({ actorId: actor.id, action: 'OFERTA_ELIMINADA', entity: 'Offer', entityId: id });
  }

  /** Las fechas son inclusivas: una oferta del 3 al 3 vale todo ese dia. */
  private parseRange(start: string, end: string) {
    let startsAt: Date, endsAt: Date;
    try { startsAt = parseDateOnly(start); endsAt = parseDateOnly(end); } catch { throw new BadRequestException('Fechas de oferta invalidas.'); }
    if (endsAt < startsAt) throw new BadRequestException('La fecha de fin no puede ser anterior a la de inicio.');
    return { startsAt, endsAt };
  }

  private async assertProduct(productId: string) {
    const product = await this.prisma.product.findUnique({ where: { id: productId }, select: { active: true } });
    if (!product?.active) throw new UnprocessableEntityException('El producto de la oferta no existe.');
  }

  private async find(id: string) {
    const offer = await this.prisma.offer.findUnique({ where: { id } });
    if (!offer || offer.archived) throw new NotFoundException('Oferta no encontrada');
    return offer;
  }
}

@Controller('offers')
export class OffersController {
  constructor(private readonly service: OffersService) {}
  @Get() list() { return this.service.list(); }
  @Post() @Roles(...ROLE_GROUPS.MANAGEMENT) create(@CurrentUser() user: AuthUser, @Body() body: OfferDto) { return this.service.create(user, body); }
  @Patch(':id') @Roles(...ROLE_GROUPS.MANAGEMENT) update(@CurrentUser() user: AuthUser, @Param('id', UuidParamPipe) id: string, @Body() body: UpdateOfferDto) { return this.service.update(user, id, body); }
  @Delete(':id') @HttpCode(204) @Roles(...ROLE_GROUPS.MANAGEMENT) remove(@CurrentUser() user: AuthUser, @Param('id', UuidParamPipe) id: string) { return this.service.remove(user, id); }
}

@Module({ controllers: [OffersController], providers: [OffersService] })
export class OffersModule {}
