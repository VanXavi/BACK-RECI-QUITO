import { Injectable, Logger } from '@nestjs/common';
import { getEnv } from '../../../core/config/env.js';
import type { Zone } from '../../settings/utils/sector-zone.js';
import { MockWeatherProvider } from './mock-weather.provider.js';
import { WeatherProvider, type WeatherCondition, type WeatherReading } from './weather.provider.js';

/** Coordenadas representativas de cada zona de Quito. */
export const ZONE_COORDS: Record<Zone, { lat: number; lon: number }> = {
  NORTE: { lat: -0.1807, lon: -78.4678 },
  CENTRO: { lat: -0.2202, lon: -78.5123 },
  SUR: { lat: -0.2863, lon: -78.5424 },
  VALLES: { lat: -0.2057, lon: -78.4296 },
};

const TTL_MS = 10 * 60_000;
const TIMEOUT_MS = 3_000;
const ENDPOINT = 'https://api.openweathermap.org/data/2.5/weather';

/** Traduce el código de condición de OpenWeather (https://openweathermap.org/weather-conditions) a la del dominio. */
export function mapOpenWeatherCode(id: number): WeatherCondition {
  if (id >= 200 && id < 300) return 'STORM';
  if (id >= 300 && id < 400) return 'LIGHT_RAIN';
  if (id === 500 || id === 520) return 'LIGHT_RAIN';
  if (id >= 500 && id < 600) return 'RAIN';
  if (id === 800 || id === 801) return 'CLEAR';
  return 'CLOUDY';
}

type OpenWeatherResponse = {
  weather?: { id: number }[];
  main?: { temp?: number };
  rain?: { '1h'?: number };
};

/**
 * Clima real con OpenWeather. Una lectura por zona cacheada 10 min en memoria (límite del plan gratuito y latencia).
 * Si la API falla o tarda más de 3 s se usa el simulado, así el bono por lluvia nunca bloquea una entrega.
 */
@Injectable()
export class OpenWeatherProvider extends WeatherProvider {
  private readonly logger = new Logger(OpenWeatherProvider.name);
  private readonly cache = new Map<Zone, { at: number; reading: WeatherReading }>();

  constructor(private readonly fallback: MockWeatherProvider) {
    super();
  }

  async current(zone: Zone, now: Date): Promise<WeatherReading> {
    const hit = this.cache.get(zone);
    if (hit && now.getTime() - hit.at < TTL_MS) return hit.reading;
    try {
      const reading = await this.fetchReading(zone);
      this.cache.set(zone, { at: now.getTime(), reading });
      return reading;
    } catch (error) {
      this.logger.warn(`OpenWeather unavailable for zone ${zone}, using fallback: ${(error as Error).message}`);
      return { ...(await this.fallback.current(zone, now)), source: 'mock:fallback' };
    }
  }

  private async fetchReading(zone: Zone): Promise<WeatherReading> {
    const key = getEnv().OPENWEATHER_API_KEY;
    if (!key) throw new Error('OPENWEATHER_API_KEY is not set');
    const { lat, lon } = ZONE_COORDS[zone];
    const url = `${ENDPOINT}?lat=${lat}&lon=${lon}&units=metric&appid=${encodeURIComponent(key)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    // No se registra la URL: contiene la clave.
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json()) as OpenWeatherResponse;
    const code = body.weather?.[0]?.id;
    if (typeof code !== 'number' || typeof body.main?.temp !== 'number') throw new Error('unexpected response shape');
    return {
      temperatureC: Math.round(body.main.temp * 10) / 10,
      condition: mapOpenWeatherCode(code),
      precipitationMm: body.rain?.['1h'] ?? 0,
      source: 'openweather',
    };
  }
}
