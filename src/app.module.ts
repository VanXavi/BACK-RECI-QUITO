import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ConfigModule } from '@nestjs/config';
import { validateEnv } from './core/config/env.js';
import { ResponseEnvelopeInterceptor } from './core/common/interceptors/response-envelope.interceptor.js';
import { AdminModule } from './modules/admin/admin.module.js';
import { SettingsModule } from './modules/settings/settings.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { CacheModule } from './core/cache/cache.module.js';
import { DatabaseModule } from './core/database/database.module.js';
import { RecyclingModule } from './modules/recycling/recycling.module.js';
import { RedemptionsModule } from './modules/redemptions/redemptions.module.js';
import { RewardsModule } from './modules/rewards/rewards.module.js';
import { MaintenanceModule } from './modules/maintenance/maintenance.module.js';
import { HealthModule } from './modules/health/health.module.js';
import { DashboardModule } from './modules/dashboard/dashboard.module.js';
import { WeatherModule } from './modules/weather/weather.module.js';
import { UserModule } from './modules/user/user.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: (config) => validateEnv(config),
    }),
    ThrottlerModule.forRoot([{ name: 'default', ttl: 60_000, limit: 120 }]),
    DatabaseModule,
    CacheModule,
    AuthModule,
    AdminModule,
    SettingsModule,
    UserModule,
    RecyclingModule,
    RewardsModule,
    RedemptionsModule,
    WeatherModule,
    DashboardModule,
    HealthModule,
    MaintenanceModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_INTERCEPTOR, useClass: ResponseEnvelopeInterceptor },
  ],
})
export class AppModule {}
