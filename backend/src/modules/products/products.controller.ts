import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { OmitType, PartialType } from '@nestjs/swagger';
import { ProductType } from '@prisma/client';
import { IsBoolean, IsEnum, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength, NotEquals, ValidateIf } from 'class-validator';
import { CurrentUser, Roles } from '../../common/auth/auth.decorator';
import { AuthUser, ROLE_GROUPS } from '../../common/auth/auth.types';
import { UuidParamPipe } from '../../common/utils/uuid-param.pipe';
import { IsUuid, Trim, TrimToNull } from '../../common/utils/validation';
import { ProductsService } from './products.service';

const MAX_AMOUNT = 9_999_999;

export class ProductDto {
  @Trim() @IsString() @MinLength(1) @MaxLength(50) sku!: string;
  @Trim() @IsString() @MinLength(1) @MaxLength(150) name!: string;
  @IsEnum(ProductType) type!: ProductType;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(MAX_AMOUNT) purchasePrice!: number;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(MAX_AMOUNT) salePrice!: number;
  @IsNumber({ maxDecimalPlaces: 3 }) @Min(0) @Max(MAX_AMOUNT) minimumStock!: number;
  @IsNumber({ maxDecimalPlaces: 3 }) @Min(0) @Max(MAX_AMOUNT) maximumStock!: number;
  @Trim() @IsString() @MinLength(1) @MaxLength(100) classification!: string;
  @IsOptional() @TrimToNull() @ValidateIf((_o, v) => v !== null) @IsUuid() supplierId?: string | null;
  @IsOptional() @Trim() @IsString() @MaxLength(2000) description?: string;
  /** Solo al crear: queda registrado como movimiento de inventario. */
  @IsOptional() @IsNumber({ maxDecimalPlaces: 3 }) @Min(0) @Max(MAX_AMOUNT) initialStock?: number;
  /** Confirmacion explicita para guardar un precio de venta menor al costo (no se almacena). */
  @IsOptional() @IsBoolean() confirmBelowCost?: boolean;
}
class UpdateProductDto extends PartialType(OmitType(ProductDto, ['initialStock'] as const)) {}
class StockAdjustmentDto {
  @IsNumber({ maxDecimalPlaces: 3 }) @NotEquals(0) @Min(-MAX_AMOUNT) @Max(MAX_AMOUNT) quantity!: number;
  @Trim() @IsString() @MinLength(3) @MaxLength(255) reason!: string;
}

@Controller('products')
export class ProductsController {
  constructor(private readonly service: ProductsService) {}
  @Get() list(@Query('search') search?: string, @Query('lowStock') lowStock?: string) { return this.service.list(typeof search === 'string' ? search.slice(0, 100) : undefined, lowStock === 'true'); }
  @Post() @Roles(...ROLE_GROUPS.FRONT_DESK) create(@CurrentUser() user: AuthUser, @Body() body: ProductDto) { return this.service.create(user, body); }
  @Get(':id') find(@Param('id', UuidParamPipe) id: string) { return this.service.find(id); }
  @Patch(':id') @Roles(...ROLE_GROUPS.FRONT_DESK) update(@CurrentUser() user: AuthUser, @Param('id', UuidParamPipe) id: string, @Body() body: UpdateProductDto) { return this.service.update(user, id, body); }
  @Delete(':id') @HttpCode(204) @Roles(...ROLE_GROUPS.MANAGEMENT) remove(@CurrentUser() user: AuthUser, @Param('id', UuidParamPipe) id: string) { return this.service.remove(user, id); }
  @Post(':id/stock-adjustments') @Roles(...ROLE_GROUPS.FRONT_DESK) adjust(@Param('id', UuidParamPipe) id: string, @CurrentUser() user: AuthUser, @Body() body: StockAdjustmentDto) { return this.service.adjustStock(id, body.quantity, user.id, body.reason); }
}
