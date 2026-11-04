import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { Public } from '../../common/auth/auth.decorator';
import { PrismaService } from '../../common/database/prisma.service';

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  /** Liveness: el proceso responde. */
  @Public() @Get() check() { return { status: 'ok', service: 'taller-rodriguez-api' }; }

  /** Readiness: la base de datos responde. Lo usa Docker para saber si la API esta lista. */
  @Public() @Get('ready')
  async ready() {
    try {
      await this.prisma.$queryRaw`SELECT 1`;
      return { status: 'ok', database: 'up' };
    } catch {
      throw new ServiceUnavailableException({ status: 'error', database: 'down' });
    }
  }
}
