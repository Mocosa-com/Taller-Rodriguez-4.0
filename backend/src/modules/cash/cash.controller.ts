import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { IsNumber, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';
import { CurrentUser, Roles } from '../../common/auth/auth.decorator';
import { AuthUser, ROLE_GROUPS } from '../../common/auth/auth.types';
import { UuidParamPipe } from '../../common/utils/uuid-param.pipe';
import { Trim } from '../../common/utils/validation';
import { CashService } from './cash.service';

class OpenDto { @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(9_999_999) openingAmount!: number; }
class CloseDto { @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(9_999_999) countedAmount!: number; @IsOptional() @Trim() @IsString() @MaxLength(1000) notes?: string; }

@Controller('cash')
@Roles(...ROLE_GROUPS.FRONT_DESK)
export class CashController {
  constructor(private readonly service: CashService) {}
  @Get('active') active() { return this.service.active(); }
  @Get('shifts') list() { return this.service.list(); }
  @Post('shifts') open(@CurrentUser() user: AuthUser, @Body() body: OpenDto) { return this.service.open(user, body.openingAmount); }
  @Post('shifts/:id/close') @HttpCode(200) close(@CurrentUser() user: AuthUser, @Param('id', UuidParamPipe) id: string, @Body() body: CloseDto) { return this.service.close(user, id, body.countedAmount, body.notes); }
}
