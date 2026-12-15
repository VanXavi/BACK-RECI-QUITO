import { Injectable } from '@nestjs/common';
import { getEnv } from '../../../core/config/env.js';
import type { Zone } from '../../settings/utils/sector-zone.js';
import { WeatherProvider, type WeatherCondition, type WeatherReading } from './weather.provider.js';

const BASE_TEMP: Record<Zone, number> = { NORTE: 14, CENTRO: 15, SUR: 14, VALLES: 19 };
const PRECIPITATION: Record<WeatherCondition, number> = { CLEAR: 0, CLOUDY: 0, LIGHT_RAIN: 1.2, RAIN: 4.5, STORM: 12 };

/** Hora local de Quito (UTC-5, sin horario de verano). */
export function quitoHour(now: Date): number {
  return (now.getUTCHours() + 24 - 5) % 24;
}

/** Hash determinista (FNV-1a) para que el mismo sector y bloque horario den siempre el mismo clima. */
function hash(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0) % 100;
}

/** Clima del altiplano: mañanas despejadas y lluvias frecuentes por la tarde. Determinista por zona y bloque de 3 h. */
export function simulatedCondition(zone: Zone, now: Date): WeatherCondition {
  const hour = quitoHour(now);
  const day = new Date(now.getTime() - 5 * 3600_000).toISOString().slice(0, 10);
  const roll = hash(`${zone}|${day}|${Math.floor(hour / 3)}`);
  const afternoon = hour >= 14 && hour < 19;
  const rainChance = afternoon ? 45 : hour >= 11 && hour < 14 ? 20 : 8;
  if (roll < rainChance * 0.15) return 'STORM';
  if (roll < rainChance * 0.55) return 'RAIN';
  if (roll < rainChance) return 'LIGHT_RAIN';
  return roll < 60 ? 'CLOUDY' : 'CLEAR';
}

@Injectable()
export class MockWeatherProvider extends WeatherProvider {
  async current(zone: Zone, now: Date): Promise<WeatherReading> {
    const forced = getEnv().WEATHER_MOCK_CONDITION;
    const condition = forced ?? simulatedCondition(zone, now);
    const hour = quitoHour(now);
    // Curva diaria: mínimo ~5 h, máximo ~14 h; la lluvia enfría.
    const diurnal = Math.sin(((hour - 8) / 24) * 2 * Math.PI) * 4;
    const rainCooling = condition === 'CLEAR' || condition === 'CLOUDY' ? 0 : -2;
    return {
      temperatureC: Math.round((BASE_TEMP[zone] + diurnal + rainCooling) * 10) / 10,
      condition,
      precipitationMm: PRECIPITATION[condition],
      source: forced ? 'mock:forced' : 'mock',
    };
  }
}
