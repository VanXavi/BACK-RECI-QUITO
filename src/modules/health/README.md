# Módulo `health`

Sondas para el orquestador (Docker, Kubernetes, balanceador). Usa `@nestjs/terminus`.

| Ruta | Qué comprueba |
| --- | --- |
| `GET /health` | **Liveness**: el proceso está vivo. No toca la base. Devuelve `{ status: "ok", uptime_seconds }`. |
| `GET /ready` | **Readiness**: `SELECT 1` a PostgreSQL con tope de 2 s. 200 con el formato estándar de Terminus; **503** si la base no contesta. |

## Particularidades

- Son **públicas**, sin límite de tasa y **fuera de `/api/v1`** (`setGlobalPrefix` las excluye).
- **No** llevan el envelope `{ success, data }` (los orquestadores esperan el formato estándar); el interceptor las exceptúa por ruta.
- El log de acceso las omite mientras responden bien (llegan cada pocos segundos); un fallo sí se registra.
- El `HEALTHCHECK` del `Dockerfile` usa `/health`.

## Archivos

`controllers/health.controller.ts`, `indicators/database.indicator.ts`, `health.docs.ts`.

## Pruebas

`test/e2e/health.e2e-spec.ts` (público, sin envelope, sin ruido en el log, 503 con la base caída simulada con `createTestApp({ brokenDb: true })`).
