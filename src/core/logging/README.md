# `core/logging`

Logging con el **logger de NestJS** (`ConsoleLogger`), sin dependencias extra.

## Qué registra

- **Una línea por petición** (`http-logging.ts`, hooks de Fastify; cubren también 404, 401 y 429): `GET /api/v1/user/profile 200 12ms user=7 id=<request-id>`. 2xx/3xx → `log`, 4xx → `warn`, 5xx → `error`.
- Las sondas `/health` y `/ready` solo se registran si fallan.
- **Eventos de negocio** (`Logger` por servicio): registro, login fallido, logout, entrega creada, QR reutilizado o inválido, canje creado/usado/rechazado.
- **Errores 500**: pila completa en el log (`HttpExceptionFilter`), nunca en la respuesta.

## Request id

Cada respuesta lleva `x-request-id`, y los errores incluyen `request_id` en el cuerpo. Se acepta el que envíe el cliente si es seguro (`[A-Za-z0-9._-]{1,64}`); si no, se genera un UUID. Sirve para correlacionar un error de la app con la línea del log.

## Qué NO se registra

Cuerpos, cabeceras, tokens, contraseñas, emails ni la query string (puede traer coordenadas). El login fallido registra el motivo y el id de usuario, no el email. Hay un e2e que lo verifica.

## Configuración

| Variable | Valores | Defecto |
| --- | --- | --- |
| `LOG_LEVEL` | `error`, `warn`, `log`, `debug`, `verbose` | `debug` en dev, `log` en producción, `error` en test |
| `LOG_FORMAT` | `json`, `pretty` | `json` en producción, `pretty` en dev |
| `ADMIN_HTTP_LOG` | `true`, `false` | `false`. Registra las peticiones del panel (`/admin/*`: HTML y assets) con el contexto `ADMIN-HTTP`. Sin el flag no se registran; la API del panel (`/api/v1/admin/*`) siempre va por `HTTP` |

En JSON cada línea es un objeto (apto para Loki, Datadog, CloudWatch…). En los tests el logger está apagado salvo que `createTestApp` reciba `{ logger }`.

## Archivos

`logger.config.ts` (nivel, formato y construcción del logger), `http-logging.ts` (hooks y formato de la línea). El adaptador que genera el request id está en `core/http/fastify-adapter.ts`.
