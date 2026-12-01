import 'reflect-metadata';
import cookie from '@fastify/cookie';
import helmet from '@fastify/helmet';
import rateLimit from '@fastify/rate-limit';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { FastifyAdapter, NestFastifyApplication } from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { PrismaExceptionFilter } from './common/errors/prisma-exception.filter';

/** TRUST_PROXY: numero de proxies de confianza delante de la API (1 con Caddy/Nginx). */
function trustProxy(value: string | undefined): boolean | ((address: string, hop: number) => boolean) {
  if (!value || value === 'false') return false;
  if (value === 'true') return true;
  const hops = Number(value);
  return Number.isInteger(hops) && hops > 0 ? (_address, hop) => hop < hops : false;
}

async function bootstrap(): Promise<void> {
  const production = process.env.NODE_ENV === 'production';
  const adapter = new FastifyAdapter({
    logger: { level: process.env.LOG_LEVEL ?? (production ? 'info' : 'debug'), redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]'] },
    trustProxy: trustProxy(process.env.TRUST_PROXY),
    // 3 MB: alcanza para una foto de vehiculo (2 MB) en base64; cada ruta valida su propio tamano.
    bodyLimit: 3_145_728,
  });
  const app = await NestFactory.create<NestFastifyApplication>(AppModule, adapter);
  const config = app.get(ConfigService);
  const swaggerEnabled = config.get<string>('SWAGGER_ENABLED', production ? 'false' : 'true') === 'true';

  await app.register(helmet, { contentSecurityPolicy: swaggerEnabled ? false : undefined, crossOriginResourcePolicy: { policy: 'same-site' } });
  await app.register(cookie);
  await app.register(rateLimit, { global: true, max: Number(config.get<string>('RATE_LIMIT_PER_MINUTE', '300')), timeWindow: '1 minute' });

  app.setGlobalPrefix('api/v1');
  const origins = config.get<string>('CORS_ORIGIN', 'http://localhost:3000').split(',').map((origin) => origin.trim()).filter(Boolean);
  app.enableCors({ origin: origins, credentials: true, methods: ['GET', 'POST', 'PATCH', 'DELETE'], maxAge: 600 });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true, forbidUnknownValues: true }));
  app.useGlobalFilters(new PrismaExceptionFilter());
  app.enableShutdownHooks();

  if (swaggerEnabled) {
    const swagger = new DocumentBuilder().setTitle('Taller Rodriguez API').setVersion('1.0').addBearerAuth().build();
    SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swagger));
  }

  const port = Number(config.get<string>('PORT', '3001'));
  await app.listen(port, config.get<string>('HOST', '0.0.0.0'));
  new Logger('Bootstrap').log(`API escuchando en el puerto ${port}${swaggerEnabled ? ' (Swagger en /docs)' : ''}`);
}

bootstrap().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
