import { timingSafeEqual } from 'node:crypto';
import { Injectable, type ExecutionContext } from '@nestjs/common';
import { AuthenticationProvider, AuthenticationRegistry, type AuthenticationResult } from '@nestjs/authentication';
import { getEnv } from '../../../core/config/env.js';

export type ValidatorPrincipal = { validator: true };

export const MARK_USED_PATH = /^\/api\/v1\/redemptions\/\d+\/mark-used\/?$/;

/**
 * Credencial del validador externo (torniquete, comercio): cabecera `X-Validator-Key`.
 * Solo es válida para `PATCH /redemptions/:id/mark-used`; en cualquier otra ruta no autentica nada.
 */
@Injectable()
export class ValidatorKeyProvider extends AuthenticationProvider<ValidatorPrincipal> {
  constructor(registry: AuthenticationRegistry) {
    super();
    registry.registerProvider(this, { order: 10 });
  }

  authenticate(context: ExecutionContext): AuthenticationResult<ValidatorPrincipal> | null {
    const expected = getEnv().VALIDATOR_API_KEY;
    const given = this.header(context, 'x-validator-key');
    if (!expected || !given) return null;

    const req = context.switchToHttp().getRequest<{ method: string; url: string }>();
    if (req.method !== 'PATCH' || !MARK_USED_PATH.test(req.url.split('?')[0]!)) return null;

    const a = Buffer.from(given);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b) ? { user: { validator: true } } : null;
  }

  challenge(): string {
    return 'ValidatorKey realm="reciquito-validator"';
  }
}
