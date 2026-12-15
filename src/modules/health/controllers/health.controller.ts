import { Controller, Get } from '@nestjs/common';
import { Public } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import { HealthCheck, HealthCheckService } from '@nestjs/terminus';
import { SkipThrottle } from '@nestjs/throttler';
import { HealthDocs } from '../health.docs.js';
import { DatabaseIndicator } from '../indicators/database.indicator.js';

/** Sondas de orquestador. Públicas, sin límite de tasa, fuera de `/api/v1` y sin el envelope `{success,data}`. */
@ApiTags('Salud')
@Public()
@SkipThrottle()
@Controller()
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly database: DatabaseIndicator,
  ) {}

  @Get('health')
  @HealthDocs.live()
  live() {
    return { status: 'ok', uptime_seconds: Math.round(process.uptime()) };
  }

  @Get('ready')
  @HealthCheck()
  @HealthDocs.ready()
  ready() {
    return this.health.check([() => this.database.check()]);
  }
}
