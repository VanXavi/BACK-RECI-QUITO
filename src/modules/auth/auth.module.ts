import { Module } from '@nestjs/common';
import { AuthenticationModule } from '@nestjs/authentication';
import { getEnv } from '../../core/config/env.js';
import { AuthController } from './controllers/auth.controller.js';
import { AuthService } from './services/auth.service.js';
import { DrizzleRefreshTokenStore } from './stores/drizzle-refresh-token.store.js';
import { JwtAuthProvider } from './providers/jwt-auth.provider.js';
import { UsersRepository } from './repositories/users.repository.js';

@Module({
  imports: [
    AuthenticationModule.forRootAsync({
      useFactory: () => ({
        accessToken: {
          key: getEnv().AUTH_SECRET,
          ttl: '15m',
          issuer: 'reciquito-api',
          audience: 'reciquito-app',
        },
        refreshToken: { ttl: '30d', absoluteTtl: '90d' },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, UsersRepository, DrizzleRefreshTokenStore, JwtAuthProvider],
  exports: [UsersRepository],
})
export class AuthModule {}
