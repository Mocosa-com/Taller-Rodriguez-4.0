import { Global, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtGuard } from './jwt.guard';
import { RolesGuard } from './roles.guard';

// Ambos guards son globales: todo endpoint requiere token salvo los marcados con @Public().
@Global()
@Module({
  providers: [JwtGuard, { provide: APP_GUARD, useExisting: JwtGuard }, { provide: APP_GUARD, useClass: RolesGuard }],
  exports: [JwtGuard],
})
export class AuthCommonModule {}
