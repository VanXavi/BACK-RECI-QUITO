import { Module } from '@nestjs/common';
import { MockWeatherProvider } from './providers/mock-weather.provider.js';
import { WeatherProvider } from './providers/weather.provider.js';
import { WeatherService } from './services/weather.service.js';

@Module({
  providers: [WeatherService, { provide: WeatherProvider, useClass: MockWeatherProvider }],
  exports: [WeatherService],
})
export class WeatherModule {}
