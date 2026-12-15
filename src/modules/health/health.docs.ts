import { applyDecorators } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiServiceUnavailableResponse } from '@nestjs/swagger';

export const HealthDocs = {
  live: () => applyDecorators(
    ApiOperation({
      summary: 'Liveness',
      description:
        'El proceso está vivo. **No consulta la base de datos**: úsalo como `HEALTHCHECK` del contenedor o `livenessProbe`. ' +
        'Ruta pública, sin límite de tasa, fuera del prefijo `/api/v1` y sin el envelope `{success,data}`.',
    }),
    ApiOkResponse({ description: 'Proceso vivo.', content: { 'application/json': { example: { status: 'ok', uptime_seconds: 3512 } } } }),
  ),
  ready: () => applyDecorators(
    ApiOperation({
      summary: 'Readiness',
      description:
        'La API puede atender tráfico: hace `SELECT 1` a PostgreSQL con un tope de 2 s. Úsalo como `readinessProbe` o para decidir cuándo enrutar tráfico. ' +
        'Formato estándar de Terminus (sin envelope). Responde **503** si la base no contesta.',
    }),
    ApiOkResponse({
      description: 'Base de datos accesible.',
      content: { 'application/json': { example: { status: 'ok', info: { database: { status: 'up' } }, error: {}, details: { database: { status: 'up' } } } } },
    }),
    ApiServiceUnavailableResponse({
      description: 'Base de datos inaccesible o lenta.',
      content: { 'application/json': { example: { success: false, statusCode: 503, error: 'Service Unavailable', message: 'Service Unavailable Exception', path: '/ready', timestamp: '2026-12-15T20:10:00.000Z' } } },
    }),
  ),
};
