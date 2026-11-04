import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { PartialType } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsIn, IsOptional, IsString, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { CurrentUser, Roles } from '../../common/auth/auth.decorator';
import { AuthUser, ROLE_GROUPS } from '../../common/auth/auth.types';
import { UuidParamPipe } from '../../common/utils/uuid-param.pipe';
import { DUI_MESSAGE, DUI_PATTERN, NIT_MESSAGE, NIT_PATTERN, NRC_MESSAGE, NRC_PATTERN, NormalizeDui, NormalizeNit, NormalizeNrc, NormalizePhone, PHONE_MESSAGE, PHONE_PATTERN, Trim, TrimToNull } from '../../common/utils/validation';
import { CustomersService } from './customers.service';

export const VISIT_FREQUENCIES = ['FRECUENTE', 'REGULAR', 'MUY_POCO'] as const;

export class CustomerDto {
  @Trim() @IsString() @MinLength(2) @MaxLength(150) name!: string;
  @NormalizePhone() @IsString() @Matches(PHONE_PATTERN, { message: PHONE_MESSAGE }) phone!: string;
  @IsOptional() @NormalizeDui() @ValidateIf((_o, v) => v !== null) @IsString() @Matches(DUI_PATTERN, { message: DUI_MESSAGE }) dui?: string | null;
  @IsOptional() @TrimToNull() @ValidateIf((_o, v) => v !== null) @IsEmail({}, { message: 'Correo invalido' }) @MaxLength(254) email?: string | null;
  @IsOptional() @Trim() @IsString() @MaxLength(500) address?: string;
  @IsOptional() @NormalizeNit() @ValidateIf((_o, v) => v !== null) @IsString() @Matches(NIT_PATTERN, { message: NIT_MESSAGE }) nit?: string | null;
  @IsOptional() @NormalizeNrc() @ValidateIf((_o, v) => v !== null) @IsString() @Matches(NRC_PATTERN, { message: NRC_MESSAGE }) nrc?: string | null;
  @IsOptional() @IsIn(VISIT_FREQUENCIES) visitFrequency?: (typeof VISIT_FREQUENCIES)[number];
  @IsOptional() @IsBoolean() active?: boolean;
}
class UpdateCustomerDto extends PartialType(CustomerDto) {}

@Controller('customers')
export class CustomersController {
  constructor(private readonly service: CustomersService) {}
  @Get() list(@Query('search') search?: string) { return this.service.list(typeof search === 'string' ? search.slice(0, 100) : undefined); }
  @Post() @Roles(...ROLE_GROUPS.FRONT_DESK) create(@Body() body: CustomerDto) { return this.service.create(body); }
  @Get(':id') find(@Param('id', UuidParamPipe) id: string) { return this.service.find(id); }
  @Patch(':id') @Roles(...ROLE_GROUPS.FRONT_DESK) update(@Param('id', UuidParamPipe) id: string, @Body() body: UpdateCustomerDto) { return this.service.update(id, body); }
  @Delete(':id') @HttpCode(204) @Roles(...ROLE_GROUPS.MANAGEMENT) remove(@CurrentUser() user: AuthUser, @Param('id', UuidParamPipe) id: string) { return this.service.remove(user, id); }
}
