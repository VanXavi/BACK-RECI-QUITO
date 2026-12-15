import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { getEnv } from '../../core/config/env.js';
import { MaintenanceService } from './services/maintenance.service.js';

/** Con `JOBS_ENABLED=false` el servicio existe pero nadie lo programa (ScheduleModule no se carga). */
@Module({
  imports: getEnv().JOBS_ENABLED ? [ScheduleModule.forRoot()] : [],
  providers: [MaintenanceService],
  exports: [MaintenanceService],
})
export class MaintenanceModule {}
