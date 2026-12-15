import { Injectable } from '@nestjs/common';
import { WeatherService } from '../../weather/services/weather.service.js';

/**
 * Fuente del bono por lluvia que consumen las entregas. Se desacopla del clima para poder
 * probar `DeliveriesService` con un multiplicador fijo.
 */
export abstract class PluvialBonusProvider {
  /** Multiplicador de PUNTOS para el sector dado (1 = sin bono). */
  abstract multiplierFor(sector: string | null): Promise<number>;
}

/** Implementación real: el multiplicador del estado pluvial del sector del usuario. */
@Injectable()
export class WeatherPluvialBonusProvider extends PluvialBonusProvider {
  constructor(private readonly weather: WeatherService) {
    super();
  }

  async multiplierFor(sector: string | null): Promise<number> {
    return (await this.weather.getPluvialStatus(sector)).multiplier;
  }
}
