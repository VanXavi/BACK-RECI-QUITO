import { isAxiosError } from 'axios';

/** Error de la API ya normalizado: `messages` trae un texto por problema (en 422, uno por campo: «campo: motivo»). */
export class ApiError extends Error {
  constructor(public readonly status: number, public readonly messages: string[]) {
    super(messages[0] ?? 'Error inesperado');
    this.name = 'ApiError';
  }
}

export class NotAdminError extends Error {
  constructor() {
    super('Esta cuenta no es administradora');
    this.name = 'NotAdminError';
  }
}

export function toApiError(error: unknown): Error {
  if (isAxiosError(error)) {
    if (!error.response) return new ApiError(0, ['No se pudo conectar con el servidor']);
    const raw = (error.response.data as { message?: string | string[] } | undefined)?.message;
    const messages = Array.isArray(raw) ? raw : raw ? [raw] : [error.response.statusText || 'Error inesperado'];
    return new ApiError(error.response.status, messages);
  }
  return error instanceof Error ? error : new Error('Error inesperado');
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.messages.join(' · ');
  return error instanceof Error ? error.message : 'Error inesperado';
}
