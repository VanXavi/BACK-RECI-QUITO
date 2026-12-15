# `common`

Piezas transversales que definen el contrato de la API.

- `filters/http-exception.filter.ts` — filtro global de errores: `{ success: false, statusCode, error, message, path, timestamp }`.
- `interceptors/response-envelope.interceptor.ts` — envuelve éxitos en `{ success: true, data }` y convierte claves a snake_case (global vía `APP_INTERCEPTOR`). Los 204 no se tocan.
