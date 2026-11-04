import { Global, Injectable, Logger, Module } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';

type Db = Prisma.TransactionClient | PrismaService;

export interface AuditEntry {
  actorId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  before?: unknown;
  after?: unknown;
  ip?: string | null;
}

const toJson = (value: unknown) => (value === undefined ? undefined : (JSON.parse(JSON.stringify(value)) as Prisma.InputJsonValue));

@Injectable()
export class AuditService {
  private readonly logger = new Logger('Audit');
  constructor(private readonly prisma: PrismaService) {}

  /** Dentro de una transaccion, la auditoria se confirma o revierte junto con la operacion. */
  async log(entry: AuditEntry, db: Db = this.prisma): Promise<void> {
    try {
      await db.auditLog.create({ data: { actorId: entry.actorId ?? null, action: entry.action, entity: entry.entity, entityId: entry.entityId ?? null, beforeData: toJson(entry.before), afterData: toJson(entry.after), ip: entry.ip ?? null } });
    } catch (error) {
      // Fuera de transaccion, un fallo de auditoria no debe tumbar la operacion principal.
      if (db !== this.prisma) throw error;
      this.logger.error(`No se pudo registrar auditoria ${entry.action}`, error instanceof Error ? error.stack : undefined);
    }
  }
}

@Global()
@Module({ providers: [AuditService], exports: [AuditService] })
export class AuditModule {}
