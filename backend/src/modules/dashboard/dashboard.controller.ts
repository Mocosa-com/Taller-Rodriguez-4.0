import { Controller, Get } from '@nestjs/common';
import { Roles } from '../../common/auth/auth.decorator';
import { ROLE_GROUPS } from '../../common/auth/auth.types';
import { DashboardService } from './dashboard.service';

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly service: DashboardService) {}
  @Get('summary') @Roles(...ROLE_GROUPS.FRONT_DESK) summary() { return this.service.summary(); }
}
