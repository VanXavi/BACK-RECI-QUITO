import { Injectable } from '@nestjs/common';
import { getEnv } from '../../../core/config/env.js';
import { RAIN_BONUS_MULTIPLIER } from '../utils/delivery-rules.js';

/**
 * Fuente del bono por lluvia. Las entregas solo conocen este contrato; la Fase 5 lo reemplaza
 * por una implementación basada en el clima del sector del usuario.
 */
export abstract class PluvialBonusProvider {
  /** Multiplicador de PUNTOS para el sector dado (1 = sin bono). */
  abstract multiplierFor(sector: string | null): Promise<number>;
}

/** Implementación inicial: interruptor global `RAIN_BONUS_ACTIVE`. */
@Injectable()
export class FlagPluvialBonusProvider extends PluvialBonusProvider {
  async multiplierFor(): Promise<number> {
    return getEnv().RAIN_BONUS_ACTIVE ? RAIN_BONUS_MULTIPLIER : 1;
  }
}
