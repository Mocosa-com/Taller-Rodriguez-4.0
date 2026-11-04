import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { FastifyReply } from 'fastify';

const UNIQUE_FIELDS: Record<string, string> = {
  dui: 'Ya existe un registro con ese DUI.',
  email: 'Ya existe un registro con ese correo.',
  plate: 'Ya existe un vehiculo con esa placa.',
  sku: 'Ya existe un producto con ese SKU.',
  status: 'Ya existe una caja abierta.',
  shiftNumber: 'Otro usuario abrio caja al mismo tiempo; recargue e intente de nuevo.',
  code: 'Conflicto al generar el correlativo; intente de nuevo.',
};

// Traduce errores de base de datos a respuestas HTTP claras sin filtrar detalles internos.
@Catch(Prisma.PrismaClientKnownRequestError, Prisma.PrismaClientUnknownRequestError, Prisma.PrismaClientValidationError)
export class PrismaExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('Database');

  catch(exception: Error, host: ArgumentsHost): void {
    const reply = host.switchToHttp().getResponse<FastifyReply>();
    const [statusCode, message] = this.translate(exception);
    if (statusCode >= 500) this.logger.error(exception.message, exception.stack);
    void reply.status(statusCode).send({ statusCode, message });
  }

  private translate(exception: Error): [number, string] {
    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      switch (exception.code) {
        case 'P2002': {
          const target = exception.meta?.target;
          const fields = Array.isArray(target) ? target.map(String) : [String(target ?? '')];
          const known = fields.map((field) => UNIQUE_FIELDS[field]).find(Boolean);
          return [HttpStatus.CONFLICT, known ?? 'Ya existe un registro con esos datos.'];
        }
        case 'P2025':
          return [HttpStatus.NOT_FOUND, 'Registro no encontrado.'];
        case 'P2003':
          return [HttpStatus.CONFLICT, 'La operacion hace referencia a un registro inexistente o en uso.'];
        case 'P2034':
          return [HttpStatus.CONFLICT, 'Otro usuario modifico los mismos datos; intente de nuevo.'];
        default:
          return [HttpStatus.INTERNAL_SERVER_ERROR, 'Error interno de base de datos.'];
      }
    }
    if (exception instanceof Prisma.PrismaClientValidationError) return [HttpStatus.BAD_REQUEST, 'Datos invalidos para la operacion.'];
    if (/check constraint/i.test(exception.message)) return [HttpStatus.UNPROCESSABLE_ENTITY, 'Los datos no cumplen las reglas de integridad del sistema.'];
    return [HttpStatus.INTERNAL_SERVER_ERROR, 'Error interno de base de datos.'];
  }
}
