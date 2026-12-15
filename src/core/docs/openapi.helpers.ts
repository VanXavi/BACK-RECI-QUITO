import { applyDecorators } from '@nestjs/common';
import { ApiBody, ApiResponse } from '@nestjs/swagger';
import { z } from 'zod';

type Json = Record<string, unknown>;

/** JSON Schema (OpenAPI 3.0) for a request body, generated from the same Zod schema that validates it. */
export function zodJsonSchema(schema: z.ZodType): Json {
  const { $schema: _ignored, ...json } = z.toJSONSchema(schema, {
    io: 'input',
    unrepresentable: 'any',
    target: 'openapi-3.0',
  }) as Json;
  const props = json.properties as Record<string, Json> | undefined;
  if (props?.email) props.email = { ...props.email, format: 'email' };
  return json;
}

/** Documents the request body from the validating Zod schema, with a realistic example. */
export function ApiZodBody(schema: z.ZodType, example: unknown, description?: string) {
  return ApiBody({
    description,
    required: true,
    schema: zodJsonSchema(schema),
    examples: { ejemplo: { summary: 'Ejemplo', value: example } },
  });
}

/** Success envelope `{ success: true, data }` with an example `data` payload. */
export function ApiOkEnvelope(status: number, description: string, dataExample: unknown, dataSchema?: Json) {
  return ApiResponse({
    status,
    description,
    schema: {
      type: 'object',
      required: ['success', 'data'],
      properties: {
        success: { type: 'boolean', example: true },
        data: dataSchema ?? { type: 'object' },
      },
      example: { success: true, data: dataExample },
    },
  });
}

const STATUS_LABEL: Record<number, string> = {
  400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found',
  409: 'Conflict', 422: 'Unprocessable Entity', 429: 'Too Many Requests',
};

/** Uniform error body produced by `HttpExceptionFilter`. */
export function ApiErrorEnvelope(status: number, description: string, message: string | string[], path = '/api/v1/...') {
  return ApiResponse({
    status,
    description,
    schema: {
      type: 'object',
      properties: {
        success: { type: 'boolean', example: false },
        statusCode: { type: 'integer', example: status },
        error: { type: 'string', example: STATUS_LABEL[status] },
        message: { oneOf: [{ type: 'string' }, { type: 'array', items: { type: 'string' } }] },
        path: { type: 'string' },
        timestamp: { type: 'string', format: 'date-time' },
      },
      example: {
        success: false, statusCode: status, error: STATUS_LABEL[status], message, path,
        timestamp: '2026-12-15T14:51:02.488Z',
      },
    },
  });
}

export const ApiValidationError = (path: string, message: string[]) =>
  ApiErrorEnvelope(422, 'Cuerpo inválido: el mensaje lista cada campo con su problema.', message, path);

export const ApiUnauthorized = (path: string) =>
  applyDecorators(
    ApiErrorEnvelope(401, 'Falta el token Bearer, es inválido o expiró (los access tokens duran 15 minutos).', 'Missing credentials', path),
  );

export const ApiTooManyRequests = (path: string, limit: string) =>
  ApiErrorEnvelope(429, `Límite de peticiones superado (${limit}). Reintentar tras 60 s.`, 'ThrottlerException: Too Many Requests', path);
