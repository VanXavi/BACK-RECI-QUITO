import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module.js';
import { WeatherModule } from '../weather/weather.module.js';
import { DeliveriesController } from './controllers/deliveries.controller.js';
import { StationsController } from './controllers/stations.controller.js';
import { WeatherPluvialBonusProvider, PluvialBonusProvider } from './providers/pluvial-bonus.provider.js';
import { DeliveriesRepository } from './repositories/deliveries.repository.js';
import { StationsRepository } from './repositories/stations.repository.js';
import { DeliveriesService } from './services/deliveries.service.js';
import { StationsService } from './services/stations.service.js';

@Module({
  imports: [WeatherModule, SettingsModule],
  controllers: [StationsController, DeliveriesController],
  providers: [
    StationsService,
    DeliveriesService,
    StationsRepository,
    DeliveriesRepository,
    { provide: PluvialBonusProvider, useClass: WeatherPluvialBonusProvider },
  ],
  exports: [PluvialBonusProvider, DeliveriesRepository, StationsRepository],
})
export class RecyclingModule {}
