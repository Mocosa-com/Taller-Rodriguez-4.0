import { BadRequestException, Body, Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { InvoiceType } from '@prisma/client';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsEnum, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { CurrentUser, Roles } from '../../common/auth/auth.decorator';
import { AuthUser, ROLE_GROUPS } from '../../common/auth/auth.types';
import { UuidParamPipe } from '../../common/utils/uuid-param.pipe';
import { DATE_PATTERN, IsUuid, Trim, TrimToUndefined } from '../../common/utils/validation';
import { InvoicesService } from './invoices.service';

class InvoiceItemDto {
  @IsUuid() productId!: string;
  @IsNumber({ maxDecimalPlaces: 3 }) @Min(0.001) @Max(100_000) quantity!: number;
}

export class InvoiceDto {
  /** Cliente registrado. Si se omite, se usa customerName (solo Consumidor Final y sin vehiculo). */
  @IsOptional() @TrimToUndefined() @IsUuid() customerId?: string;
  @IsOptional() @TrimToUndefined() @IsString() @MinLength(2) @MaxLength(150) customerName?: string;
  @IsOptional() @TrimToUndefined() @IsUuid() vehicleId?: string;
  @IsEnum(InvoiceType) type!: InvoiceType;
  @IsOptional() @TrimToUndefined() @IsUuid() offerId?: string;
  /** Descuento manual en %, excluyente con la oferta. */
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100) manualDiscountPercent?: number;
  @IsArray() @ArrayMinSize(1, { message: 'La factura requiere al menos un item' }) @ArrayMaxSize(200) @ValidateNested({ each: true }) @Type(() => InvoiceItemDto) items!: InvoiceItemDto[];
}

class AnnulDto { @Trim() @IsString() @MinLength(3) @MaxLength(500) reason!: string; }

@Controller('invoices')
export class InvoicesController {
  constructor(private readonly service: InvoicesService) {}

  @Get() @Roles(...ROLE_GROUPS.FRONT_DESK)
  list(@Query('from') from?: string, @Query('to') to?: string) {
    if ((from && !DATE_PATTERN.test(from)) || (to && !DATE_PATTERN.test(to))) throw new BadRequestException('Las fechas deben tener formato AAAA-MM-DD.');
    return this.service.list(from, to);
  }

  @Get(':id') @Roles(...ROLE_GROUPS.FRONT_DESK) find(@Param('id', UuidParamPipe) id: string) { return this.service.find(id); }
  @Post() @Roles(...ROLE_GROUPS.FRONT_DESK) create(@CurrentUser() user: AuthUser, @Body() body: InvoiceDto) { return this.service.create(user, body); }
  @Post(':id/annul') @HttpCode(200) @Roles(...ROLE_GROUPS.MANAGEMENT) annul(@Param('id', UuidParamPipe) id: string, @CurrentUser() user: AuthUser, @Body() body: AnnulDto) { return this.service.annul(id, user, body.reason); }
}
