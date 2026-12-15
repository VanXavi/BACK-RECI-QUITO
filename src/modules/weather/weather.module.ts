import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module.js';
import { getEnv } from '../../core/config/env.js';
import { MockWeatherProvider } from './providers/mock-weather.provider.js';
import { OpenWeatherProvider } from './providers/openweather-weather.provider.js';
import { WeatherProvider } from './providers/weather.provider.js';
import { WeatherService } from './services/weather.service.js';

/** Con `OPENWEATHER_API_KEY` se usa clima real; si además hay `WEATHER_MOCK_CONDITION` manda el simulado (demos y tests). */
@Module({
  imports: [SettingsModule],
  providers: [
    WeatherService,
    MockWeatherProvider,
    OpenWeatherProvider,
    {
      provide: WeatherProvider,
      inject: [MockWeatherProvider, OpenWeatherProvider],
      useFactory: (mock: MockWeatherProvider, real: OpenWeatherProvider): WeatherProvider => {
        const env = getEnv();
        return env.OPENWEATHER_API_KEY && !env.WEATHER_MOCK_CONDITION ? real : mock;
      },
    },
  ],
  exports: [WeatherService],
})
export class WeatherModule {}
