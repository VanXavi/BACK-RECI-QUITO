import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import { map, type Observable } from 'rxjs';

export function toSnakeCase(key: string): string {
  return key.replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase();
}

/** Recursively converts object keys to snake_case; Dates become ISO strings. */
export function snakeCaseKeys(value: unknown): unknown {
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(snakeCaseKeys);
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [
        toSnakeCase(k),
        snakeCaseKeys(v),
      ]),
    );
  }
  return value;
}

const PROBE_PATHS = /^\/(health|ready)(\?|$)/;

/** Wraps every success body as `{ success: true, data }` with snake_case keys (API contract). */
@Injectable()
export class ResponseEnvelopeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    // Las sondas de salud (/health, /ready) mantienen el formato estándar que esperan los orquestadores.
    const url = context.switchToHttp().getRequest<{ url?: string }>()?.url ?? '';
    if (PROBE_PATHS.test(url)) return next.handle();
    return next.handle().pipe(
      map((body) => (body === undefined ? body : { success: true, data: snakeCaseKeys(body) })),
    );
  }
}
