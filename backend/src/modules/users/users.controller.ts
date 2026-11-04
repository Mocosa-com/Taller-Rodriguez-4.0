import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { CurrentUser, Roles } from '../../common/auth/auth.decorator';
import { AuthUser, ROLE_GROUPS } from '../../common/auth/auth.types';
import { UuidParamPipe } from '../../common/utils/uuid-param.pipe';
import { CreateUserDto, UpdateUserDto } from './users.dto';
import { UsersService } from './users.service';

@Controller('users')
export class UsersController {
  constructor(private readonly service: UsersService) {}
  @Get() list(@CurrentUser() user: AuthUser) { return this.service.list(user); }
  @Post() @Roles(...ROLE_GROUPS.MANAGEMENT) create(@CurrentUser() user: AuthUser, @Body() body: CreateUserDto) { return this.service.create(user, body); }
  @Patch(':id') @Roles(...ROLE_GROUPS.MANAGEMENT) update(@CurrentUser() user: AuthUser, @Param('id', UuidParamPipe) id: string, @Body() body: UpdateUserDto) { return this.service.update(user, id, body); }
  @Delete(':id') @HttpCode(204) @Roles(...ROLE_GROUPS.MANAGEMENT) remove(@CurrentUser() user: AuthUser, @Param('id', UuidParamPipe) id: string) { return this.service.deactivate(user, id); }
}
