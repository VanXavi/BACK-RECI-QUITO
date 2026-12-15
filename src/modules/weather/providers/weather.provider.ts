import type { Zone } from '../../settings/utils/sector-zone.js';

export type WeatherCondition = 'CLEAR' | 'CLOUDY' | 'LIGHT_RAIN' | 'RAIN' | 'STORM';

export type WeatherReading = {
  temperatureC: number;
  condition: WeatherCondition;
  /** Precipitación estimada en mm/h. */
  precipitationMm: number;
  source: string;
};

/**
 * Fuente de clima. Hoy `MockWeatherProvider`; para un proveedor real (Open-Meteo, INAMHI...) basta otra
 * implementación registrada en `WeatherModule`: el resto del sistema solo conoce este contrato.
 */
export abstract class WeatherProvider {
  abstract current(zone: Zone, now: Date): Promise<WeatherReading>;
}
