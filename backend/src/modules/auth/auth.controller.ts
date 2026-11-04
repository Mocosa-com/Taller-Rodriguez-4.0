import { Body, Controller, Get, HttpCode, Patch, Post, Req, Res } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { RouteConfig } from '@nestjs/platform-fastify';
import { IsEmail, IsOptional, IsString, IsUrl, Matches, MaxLength, MinLength, ValidateIf } from 'class-validator';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { ClientIp, CurrentUser, Public } from '../../common/auth/auth.decorator';
import { AuthUser, REFRESH_COOKIE } from '../../common/auth/auth.types';
import { NormalizePhone, PASSWORD_MESSAGE, PASSWORD_PATTERN, PHONE_MESSAGE, PHONE_PATTERN, Trim, TrimToNull } from '../../common/utils/validation';
import { AuthService, SessionTokens } from './auth.service';

class LoginDto {
  @Trim() @IsString() @MinLength(1) @MaxLength(254) identifier!: string;
  @IsString() @MinLength(1) @MaxLength(128) password!: string;
}

class ChangePasswordDto {
  @IsString() @MaxLength(128) currentPassword!: string;
  @IsString() @Matches(PASSWORD_PATTERN, { message: PASSWORD_MESSAGE }) newPassword!: string;
}

class UpdateProfileDto {
  @IsOptional() @Trim() @IsString() @MinLength(2) @MaxLength(150) name?: string;
  @IsOptional() @NormalizePhone() @IsString() @Matches(PHONE_PATTERN, { message: PHONE_MESSAGE }) phone?: string;
  @IsOptional() @TrimToNull() @ValidateIf((_o, v) => v !== null) @IsEmail({}, { message: 'Correo invalido' }) @MaxLength(254) email?: string | null;
  @IsOptional() @TrimToNull() @ValidateIf((_o, v) => v !== null) @IsUrl({ protocols: ['https'], require_protocol: true }, { message: 'La foto debe ser una URL https' }) @MaxLength(2048) avatarUrl?: string | null;
}

// Limite estricto contra fuerza bruta (por IP), ademas del bloqueo por cuenta.
const LOGIN_RATE_LIMIT = { rateLimit: { max: 20, timeWindow: '1 minute' } };

@Controller('auth')
export class AuthController {
  private readonly secureCookie: boolean;

  constructor(private readonly service: AuthService, config: ConfigService) {
    this.secureCookie = config.get<string>('COOKIE_SECURE', config.get<string>('NODE_ENV') === 'production' ? 'true' : 'false') === 'true';
  }

  @Public() @Post('login') @HttpCode(200) @RouteConfig(LOGIN_RATE_LIMIT)
  async login(@Body() body: LoginDto, @ClientIp() ip: string, @Res({ passthrough: true }) reply: FastifyReply) {
    const { tokens, user } = await this.service.login(body.identifier, body.password, ip);
    return this.startSession(reply, tokens, user);
  }

  @Public() @Post('refresh') @HttpCode(200) @RouteConfig({ rateLimit: { max: 30, timeWindow: '1 minute' } })
  async refresh(@Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply) {
    try {
      const { tokens, user } = await this.service.refresh(request.cookies[REFRESH_COOKIE]);
      return this.startSession(reply, tokens, user);
    } catch (error) {
      this.clearCookie(reply);
      throw error;
    }
  }

  @Public() @Post('logout') @HttpCode(204)
  async logout(@Req() request: FastifyRequest, @Res({ passthrough: true }) reply: FastifyReply): Promise<void> {
    await this.service.logout(request.cookies[REFRESH_COOKIE]);
    this.clearCookie(reply);
  }

  @Get('me') me(@CurrentUser() user: AuthUser) { return this.service.me(user.id); }

  @Patch('me') updateProfile(@CurrentUser() user: AuthUser, @Body() body: UpdateProfileDto) { return this.service.updateProfile(user.id, body); }

  @Patch('me/password') @HttpCode(204) @RouteConfig(LOGIN_RATE_LIMIT)
  async changePassword(@CurrentUser() user: AuthUser, @Body() body: ChangePasswordDto, @Res({ passthrough: true }) reply: FastifyReply): Promise<void> {
    await this.service.changePassword(user.id, body.currentPassword, body.newPassword);
    // La sesion actual tambien se renueva para que siga funcionando sin volver a iniciar sesion.
    const { tokens } = await this.service.refreshAfterPasswordChange(user.id);
    this.setCookie(reply, tokens);
  }

  private startSession(reply: FastifyReply, tokens: SessionTokens, user: unknown) {
    this.setCookie(reply, tokens);
    return { accessToken: tokens.accessToken, user };
  }

  private setCookie(reply: FastifyReply, tokens: SessionTokens): void {
    // HttpOnly: el JavaScript del navegador no puede leer el token de sesion (mitiga XSS).
    void reply.setCookie(REFRESH_COOKIE, tokens.refreshToken, { httpOnly: true, secure: this.secureCookie, sameSite: 'strict', path: '/api/v1/auth', expires: tokens.refreshExpiresAt });
  }

  private clearCookie(reply: FastifyReply): void {
    void reply.clearCookie(REFRESH_COOKIE, { httpOnly: true, secure: this.secureCookie, sameSite: 'strict', path: '/api/v1/auth' });
  }
}
