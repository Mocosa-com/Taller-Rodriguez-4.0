import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, Res } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { PartialType } from '@nestjs/swagger';
import { VehicleStatus } from '@prisma/client';
import { Transform } from 'class-transformer';
import { IsEnum, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import { CurrentUser, Roles } from '../../common/auth/auth.decorator';
import { AuthUser, ROLE_GROUPS } from '../../common/auth/auth.types';
import { UuidParamPipe } from '../../common/utils/uuid-param.pipe';
import { IsDateOnly, IsUuid, Trim, TrimToNull } from '../../common/utils/validation';
import { MAX_PHOTO_BASE64, VehiclesService } from './vehicles.service';

export class VehicleDto {
  @IsUuid() customerId!: string;
  /** null o vacio = placa en tramite. */
  @IsOptional() @TrimToNull() @Transform(({ value }) => (typeof value === 'string' ? value.toUpperCase() : value)) @ValidateIf((_o, v) => v !== null) @IsString() @MaxLength(20) plate?: string | null;
  @Trim() @IsString() @MinLength(1) @MaxLength(80) make!: string;
  @Trim() @IsString() @MinLength(1) @MaxLength(80) model!: string;
  @IsInt() @Min(1900) @Max(2200) modelYear!: number;
  @IsOptional() @IsString() @MaxLength(5000) diagnosis?: string;
  @IsOptional() @TrimToNull() @ValidateIf((_o, v) => v !== null) @IsUuid() assignedMechanicId?: string | null;
  @IsOptional() @IsEnum(VehicleStatus) status?: VehicleStatus;
  @IsOptional() @IsDateOnly() intakeAt?: string;
  /** Fecha estimada de salida (YYYY-MM-DD) o null para quitarla. */
  @IsOptional() @TrimToNull() @ValidateIf((_o, v) => v !== null) @IsDateOnly() estimatedExitOn?: string | null;
}
export class UpdateVehicleDto extends PartialType(VehicleDto) {}
/** Foto codificada en base64 (JPEG, PNG o WebP); la descripcion de lo que esta mal es opcional. */
class PhotoDto {
  @IsString() @MinLength(16) @MaxLength(MAX_PHOTO_BASE64) data!: string;
  @IsOptional() @Trim() @IsString() @MaxLength(500) description?: string;
}
class PhotoDescriptionDto { @Trim() @IsString() @MaxLength(500) description!: string; }
class TaskDto { @Trim() @IsString() @MinLength(1) @MaxLength(500) description!: string; }

/** Igual que UuidParamPipe pero permite omitir el parametro. */
class UuidParamPipeOptional extends UuidParamPipe {
  override transform(value: string): string { return value === undefined ? (undefined as unknown as string) : super.transform(value); }
}

@Controller('vehicles')
export class VehiclesController {
  constructor(private readonly service: VehiclesService) {}
  @Get() list(@Query('customerId', new UuidParamPipeOptional()) customerId?: string) { return this.service.list(customerId); }
  @Post() @Roles(...ROLE_GROUPS.FRONT_DESK) create(@CurrentUser() user: AuthUser, @Body() body: VehicleDto) { return this.service.create(user, body); }
  @Get(':id') find(@Param('id', UuidParamPipe) id: string) { return this.service.find(id); }
  @Patch(':id') update(@CurrentUser() user: AuthUser, @Param('id', UuidParamPipe) id: string, @Body() body: UpdateVehicleDto) { return this.service.update(user, id, body); }
  @Delete(':id') @HttpCode(204) @Roles(...ROLE_GROUPS.MANAGEMENT) remove(@CurrentUser() user: AuthUser, @Param('id', UuidParamPipe) id: string) { return this.service.remove(user, id); }
  @Post(':id/deliver') @HttpCode(200) deliver(@CurrentUser() user: AuthUser, @Param('id', UuidParamPipe) id: string) { return this.service.update(user, id, { status: VehicleStatus.ENTREGADO }); }
  @Post(':id/tasks') addTask(@CurrentUser() user: AuthUser, @Param('id', UuidParamPipe) id: string, @Body() body: TaskDto) { return this.service.addTask(user, id, body.description); }
  @Post(':id/photos') addPhoto(@CurrentUser() user: AuthUser, @Param('id', UuidParamPipe) id: string, @Body() body: PhotoDto) { return this.service.addPhoto(user, id, body.data, body.description ?? ''); }
  @Get(':id/photos/:photoId') async photo(@Param('id', UuidParamPipe) id: string, @Param('photoId', UuidParamPipe) photoId: string, @Res() reply: FastifyReply) {
    const photo = await this.service.photo(id, photoId);
    return reply.header('Content-Type', photo.mimeType).header('Cache-Control', 'private, max-age=86400, immutable').header('Content-Disposition', 'inline').send(Buffer.from(photo.data));
  }
  @Patch(':id/photos/:photoId') describePhoto(@CurrentUser() user: AuthUser, @Param('id', UuidParamPipe) id: string, @Param('photoId', UuidParamPipe) photoId: string, @Body() body: PhotoDescriptionDto) { return this.service.describePhoto(user, id, photoId, body.description); }
  @Delete(':id/photos/:photoId') removePhoto(@CurrentUser() user: AuthUser, @Param('id', UuidParamPipe) id: string, @Param('photoId', UuidParamPipe) photoId: string) { return this.service.removePhoto(user, id, photoId); }
  @Delete(':id/tasks/:taskId') removeTask(@CurrentUser() user: AuthUser, @Param('id', UuidParamPipe) id: string, @Param('taskId', UuidParamPipe) taskId: string) { return this.service.removeTask(user, id, taskId); }
}
