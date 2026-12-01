import { PartialType } from '@nestjs/swagger';
import { UserRole } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEmail, IsEnum, IsIn, IsNumber, IsOptional, IsString, IsUrl, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { IsDateOnly, NormalizePhone, PASSWORD_MESSAGE, PASSWORD_PATTERN, PHONE_MESSAGE, PHONE_PATTERN, Trim, TrimToNull } from '../../common/utils/validation';

// DUI salvadoreno: 8 digitos, guion y digito verificador. Se acepta sin guion y se normaliza.
const normalizeDui = () => Transform(({ value }) => {
  if (typeof value !== 'string') return value;
  const digits = value.replace(/\D/g, '');
  return digits.length === 9 ? `${digits.slice(0, 8)}-${digits.slice(8)}` : value.trim();
});

export const PAY_FREQUENCIES = ['MENSUAL', 'QUINCENAL'] as const;

export class CreateUserDto {
  @Trim() @IsString() @MinLength(2) @MaxLength(150) name!: string;
  @normalizeDui() @Matches(/^\d{8}-\d$/, { message: 'El DUI debe tener el formato 00000000-0' }) dui!: string;
  @NormalizePhone() @IsString() @Matches(PHONE_PATTERN, { message: PHONE_MESSAGE }) phone!: string;
  @IsOptional() @TrimToNull() @ValidateIf((_o, v) => v !== null) @IsEmail({}, { message: 'Correo invalido' }) @MaxLength(254) email?: string | null;
  @IsEnum(UserRole) role!: UserRole;
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(9_999_999) baseSalary!: number;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100) commissionPercent?: number;
  @IsDateOnly() hiredAt!: string;
  @IsOptional() @IsBoolean() hasLicense?: boolean;
  /** MENSUAL: un pago al mes. QUINCENAL: dos pagos (dia 15 y fin de mes), cada uno con la mitad del sueldo base. */
  @IsOptional() @IsIn(PAY_FREQUENCIES) payFrequency?: (typeof PAY_FREQUENCIES)[number];
  @IsOptional() @TrimToNull() @ValidateIf((_o, v) => v !== null) @IsUrl({ protocols: ['https'], require_protocol: true }, { message: 'La foto debe ser una URL https' }) @MaxLength(2048) avatarUrl?: string | null;
  @IsString() @Matches(PASSWORD_PATTERN, { message: PASSWORD_MESSAGE }) password!: string;
}

export class UpdateUserDto extends PartialType(CreateUserDto) {}
