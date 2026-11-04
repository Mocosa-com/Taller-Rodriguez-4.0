import { Body, Controller, Delete, Get, HttpCode, Injectable, Module, NotFoundException, Param, Patch, Post } from '@nestjs/common';
import { PartialType } from '@nestjs/swagger';
import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength, ValidateIf } from 'class-validator';
import { AuditService } from '../../common/audit/audit.service';
import { CurrentUser, Roles } from '../../common/auth/auth.decorator';
import { AuthUser, ROLE_GROUPS } from '../../common/auth/auth.types';
import { PrismaService } from '../../common/database/prisma.service';
import { UuidParamPipe } from '../../common/utils/uuid-param.pipe';
import { Trim, TrimToNull } from '../../common/utils/validation';

class SupplierDto {
  @Trim() @IsString() @MinLength(2) @MaxLength(150) name!: string;
  @IsOptional() @Trim() @IsString() @MaxLength(30) phone?: string;
  @IsOptional() @Trim() @IsString() @MaxLength(150) location?: string;
  @IsOptional() @TrimToNull() @ValidateIf((_o, v) => v !== null) @IsEmail({}, { message: 'Correo invalido' }) @MaxLength(254) email?: string | null;
  @IsIn(['NACIONAL', 'INTERNACIONAL']) supplierType!: 'NACIONAL' | 'INTERNACIONAL';
  @IsOptional() @TrimToNull() @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(100) country?: string | null;
}
class UpdateSupplierDto extends PartialType(SupplierDto) {}

@Injectable()
export class SuppliersService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  list() { return this.prisma.supplier.findMany({ where: { active: true }, orderBy: { name: 'asc' } }); }

  create(data: SupplierDto) {
    return this.prisma.supplier.create({ data: { ...data, phone: data.phone ?? '', location: data.location ?? '', email: data.email?.toLowerCase() ?? null } });
  }

  async update(id: string, data: UpdateSupplierDto) {
    await this.find(id);
    return this.prisma.supplier.update({ where: { id }, data: { ...data, email: data.email === undefined ? undefined : data.email?.toLowerCase() ?? null } });
  }

  /** Baja logica: los productos conservan la referencia historica a su proveedor. */
  async remove(actor: AuthUser, id: string): Promise<void> {
    const before = await this.find(id);
    await this.prisma.supplier.update({ where: { id }, data: { active: false } });
    await this.audit.log({ actorId: actor.id, action: 'PROVEEDOR_DESACTIVADO', entity: 'Supplier', entityId: id, before: { name: before.name } });
  }

  private async find(id: string) {
    const supplier = await this.prisma.supplier.findUnique({ where: { id } });
    if (!supplier?.active) throw new NotFoundException('Proveedor no encontrado');
    return supplier;
  }
}

@Controller('suppliers')
export class SuppliersController {
  constructor(private readonly service: SuppliersService) {}
  @Get() list() { return this.service.list(); }
  @Post() @Roles(...ROLE_GROUPS.FRONT_DESK) create(@Body() body: SupplierDto) { return this.service.create(body); }
  @Patch(':id') @Roles(...ROLE_GROUPS.FRONT_DESK) update(@Param('id', UuidParamPipe) id: string, @Body() body: UpdateSupplierDto) { return this.service.update(id, body); }
  @Delete(':id') @HttpCode(204) @Roles(...ROLE_GROUPS.MANAGEMENT) remove(@CurrentUser() user: AuthUser, @Param('id', UuidParamPipe) id: string) { return this.service.remove(user, id); }
}

@Module({ controllers: [SuppliersController], providers: [SuppliersService] })
export class SuppliersModule {}
