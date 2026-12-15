import { Injectable } from '@nestjs/common';
import { getEnv } from '../../../core/config/env.js';
import { WeatherProvider, type WeatherCondition } from '../providers/weather.provider.js';
import { SettingsService } from '../../settings/services/settings.service.js';
import type { Zone } from '../../settings/utils/sector-zone.js';

const RAINY: readonly WeatherCondition[] = ['LIGHT_RAIN', 'RAIN', 'STORM'];

const LABELS: Record<WeatherCondition, string> = {
  CLEAR: 'Despejado', CLOUDY: 'Nublado', LIGHT_RAIN: 'Llovizna', RAIN: 'Lluvia', STORM: 'Tormenta',
};

const MESSAGES: Record<WeatherCondition, string> = {
  CLEAR: 'Cielo despejado en tu sector. Es buen momento para llevar tus envases a un Punto Verde antes de que llegue la lluvia de la tarde.',
  CLOUDY: 'Cielo nublado: puede llover más tarde. Recicla hoy y evita que botellas y latas terminen tapando alcantarillas y quebradas.',
  LIGHT_RAIN: 'Llovizna en tu sector: recicla ahora y gana +10% de PUNTOS. Cada envase que llevas a un Punto Verde es uno menos en las alcantarillas.',
  RAIN: 'Lluvia en tu sector: ¡bono activo! Recicla ahora y gana +10% de PUNTOS mientras ayudas a evitar taponamientos en desagües y quebradas.',
  STORM: 'Tormenta en tu sector: bono +10% activo, pero cuídate. Si no es seguro salir, guarda tus envases; los desagües se saturan con la basura que arrastra el agua.',
};

export type PluvialStatus = {
  sector: string | null;
  zone: Zone;
  temperatureC: number;
  weatherCondition: WeatherCondition;
  weatherLabel: string;
  precipitationMm: number;
  rainBonusActive: boolean;
  multiplier: number;
  message: string;
  source: string;
  updatedAt: Date;
};

/**
 * Regla del bono por lluvia: se activa cuando el clima de la zona del sector es llovizna, lluvia o tormenta,
 * o si `RAIN_BONUS_ACTIVE=true` lo fuerza (demos y pruebas). La fuente del clima es intercambiable (`WeatherProvider`).
 */
@Injectable()
export class WeatherService {
  constructor(
    private readonly provider: WeatherProvider,
    private readonly settings: SettingsService,
  ) {}

  async getPluvialStatus(sector: string | null | undefined, now: Date = new Date()): Promise<PluvialStatus> {
    const { zone } = await this.settings.resolveZone(sector);
    const reading = await this.provider.current(zone, now);
    const raining = RAINY.includes(reading.condition);
    const rainBonusActive = raining || getEnv().RAIN_BONUS_ACTIVE;
    const bonusMultiplier = rainBonusActive ? await this.settings.getRainMultiplier() : 1;
    return {
      sector: sector ?? null,
      zone,
      temperatureC: reading.temperatureC,
      weatherCondition: reading.condition,
      weatherLabel: LABELS[reading.condition],
      precipitationMm: reading.precipitationMm,
      rainBonusActive,
      multiplier: bonusMultiplier,
      message: raining || !rainBonusActive ? MESSAGES[reading.condition] : `${MESSAGES[reading.condition]} Hoy hay bono +10% de PUNTOS activado por la campaña.`,
      source: reading.source,
      updatedAt: now,
    };
  }
}
