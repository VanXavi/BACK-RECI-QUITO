import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import { ApiTags } from '@nestjs/swagger';
import { AuthDocs } from '../auth.docs.js';
import { AuthService } from '../services/auth.service.js';
import type { UserRow } from '../repositories/users.repository.js';
import {
  loginSchema,
  logoutSchema,
  refreshSchema,
  registerSchema,
  type LoginInput,
  type LogoutInput,
  type RefreshInput,
  type RegisterInput,
} from '../schemas/auth.schemas.js';

@ApiTags('Autenticación')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('register')
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @AuthDocs.register()
  register(@Body({ schema: registerSchema }) body: RegisterInput) {
    return this.auth.register(body);
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @AuthDocs.login()
  login(@Body({ schema: loginSchema }) body: LoginInput) {
    return this.auth.login(body);
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @AuthDocs.refresh()
  refresh(@Body({ schema: refreshSchema }) body: RefreshInput) {
    return this.auth.refresh(body.refresh_token);
  }

  /** Bearer-protected (global guard). */
  @Post('logout')
  @HttpCode(204)
  @AuthDocs.logout()
  async logout(
    @CurrentUser() user: UserRow,
    @Body({ schema: logoutSchema }) body: LogoutInput,
  ): Promise<void> {
    await this.auth.logout(user.id, body.refresh_token);
  }
}
