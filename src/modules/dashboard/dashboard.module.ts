import { Module } from '@nestjs/common';
import { RecyclingModule } from '../recycling/recycling.module.js';
import { RewardsModule } from '../rewards/rewards.module.js';
import { WeatherModule } from '../weather/weather.module.js';
import { DashboardController } from './controllers/dashboard.controller.js';
import { DashboardService } from './services/dashboard.service.js';

@Module({
  imports: [RewardsModule, RecyclingModule, WeatherModule],
  controllers: [DashboardController],
  providers: [DashboardService],
})
export class DashboardModule {}
