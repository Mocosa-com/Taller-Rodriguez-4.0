import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuditModule } from './common/audit/audit.service';
import { AuthCommonModule } from './common/auth/auth.module';
import { DatabaseModule } from './common/database/database.module';
import { validateEnv } from './config/env.validation';
import { AuthModule } from './modules/auth/auth.module';
import { CashModule } from './modules/cash/cash.module';
import { CustomersModule } from './modules/customers/customers.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { HealthModule } from './modules/health/health.module';
import { InvoicesModule } from './modules/invoices/invoices.module';
import { OffersModule } from './modules/offers/offers.module';
import { PayrollModule } from './modules/payroll/payroll.module';
import { ProductsModule } from './modules/products/products.module';
import { ReportsModule } from './modules/reports/reports.module';
import { SuppliersModule } from './modules/suppliers/suppliers.module';
import { UsersModule } from './modules/users/users.module';
import { VacationsModule } from './modules/vacations/vacations.module';
import { VehiclesModule } from './modules/vehicles/vehicles.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    DatabaseModule, AuditModule, AuthCommonModule,
    AuthModule, UsersModule, CustomersModule, VehiclesModule, ProductsModule, SuppliersModule, OffersModule,
    CashModule, InvoicesModule, ReportsModule, PayrollModule, VacationsModule, DashboardModule, HealthModule,
  ],
})
export class AppModule {}
