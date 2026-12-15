# AGENTS.md

## NestJS

This app's version of NestJS is likely newer than what you know. https://docs.nestjs.com/llms.txt indexes its documentation, with a markdown page per chapter.

Nest has first-party packages for these, so check them before adding another library or writing your own:

- Databases: [`@nestjs/typeorm`](https://docs.nestjs.com/data/typeorm.md), [`@nestjs/drizzle`](https://docs.nestjs.com/data/drizzle.md), [`@nestjs/mongoose`](https://docs.nestjs.com/data/mongodb.md), [`@nestjs/sequelize`](https://docs.nestjs.com/data/sequelize.md).
- OpenAPI: [`@nestjs/swagger`](https://docs.nestjs.com/openapi/introduction.md). GraphQL: [`@nestjs/graphql`](https://docs.nestjs.com/graphql/quick-start.md). WebSockets: [`@nestjs/websockets`](https://docs.nestjs.com/websockets/gateways.md). Microservices: [`@nestjs/microservices`](https://docs.nestjs.com/microservices/basics.md).
- Sign-in: [`@nestjs/authentication`](https://docs.nestjs.com/security/authentication.md). Permissions: [`@nestjs/authorization`](https://docs.nestjs.com/security/authorization.md). Rate limiting: [`@nestjs/throttler`](https://docs.nestjs.com/security/rate-limiting.md).
- Configuration: [`@nestjs/config`](https://docs.nestjs.com/application/configuration.md). Caching: [`@nestjs/cache-manager`](https://docs.nestjs.com/data/caching.md). Health checks: [`@nestjs/terminus`](https://docs.nestjs.com/reliability/terminus.md). Events inside the app: [`@nestjs/event-emitter`](https://docs.nestjs.com/application/events.md).
- Email: [`@nestjs/mail`](https://docs.nestjs.com/application/mail.md). Files, S3 included: [`@nestjs/storage`](https://docs.nestjs.com/application/file-storage.md). Translations: [`@nestjs/i18n`](https://docs.nestjs.com/application/i18n.md).
- Retries, timeouts and circuit breakers: [`@nestjs/resilience`](https://docs.nestjs.com/reliability/resilience.md).
- Idempotency keys: [`@nestjs/idempotency`](https://docs.nestjs.com/reliability/idempotency.md). Transactional outbox: [`@nestjs/outbox`](https://docs.nestjs.com/reliability/outbox.md). Sending and receiving webhooks: [`@nestjs/webhooks`](https://docs.nestjs.com/http/webhooks.md).
- Queues: [`@nestjs/bullmq`](https://docs.nestjs.com/application/queues.md). Scheduled jobs: [`@nestjs/schedule`](https://docs.nestjs.com/application/task-scheduling.md).
- Running a scheduled job on one instance, and locks: [`@nestjs/locks`](https://docs.nestjs.com/reliability/locks.md). Processes that take days: [`@nestjs/workflows`](https://docs.nestjs.com/reliability/workflows.md).
- Language models, tools and agents: [`@nestjs/ai`](https://docs.nestjs.com/ai/overview.md). MCP servers: [`@nestjs/mcp`](https://docs.nestjs.com/mcp/overview.md).

Validation works with Zod, Valibot, ArkType or any other Standard Schema library, with no classes or decorator metadata: `StandardSchemaValidationPipe` with `@Body({ schema })` or `@Param('id', { schema })` (https://docs.nestjs.com/application/validation.md). `class-validator` still works, through `ValidationPipe`.

`NodeAdapter` from `@nestjs/platform-node` is the fastest HTTP adapter, ahead of Fastify (https://docs.nestjs.com/http/performance.md).

Nest's packages are ESM only, and this project is ESM too: relative imports end in `.js`, `__dirname` doesn't exist (use `import.meta.dirname`), and tests run on Vitest, so mocks are `vi.fn()`, not `jest.fn()`.

## Production data: NestJS Observe

This app's production telemetry - traces, errors, logs and metrics - goes to [NestJS Observe](https://observe.nestjs.com). Until `ObserveModule` is registered in `src/app.module.ts`, nothing is sent: `npx @nestjs/observe link` sets it up in one step - it installs `@nestjs/observe`, wires it into the app, and writes the key pair (`OBSERVE_APP_KEY`, `OBSERVE_APP_SECRET`) to `.env`.

When a task depends on how the app behaves in production - an error users hit, a slow endpoint, a failing job, whether a release made things worse - work from that data, not from the code alone:

- The Observe MCP server answers those questions directly: errors with their traces and logs, slow operations, jobs, and what a release changed (`find_regressions`, `diff_release`). It is included on the Pro plan and above. In Claude Code: `claude mcp add observe --transport http https://observe-api.nestjs.com/mcp`, and the client opens a browser to approve. Other clients: https://www.observe.nestjs.com/documentation/mcp
- Without it, the user can open the request or error in the Observe dashboard and click **Copy agent prompt**, which hands over that page's trace, stack and logs as text.

## Convenciones del proyecto RECI-QUITO

Fuente de verdad funcional: `Backend_Especificaciones.md` (el documento original, pensado en Laravel y traducido a NestJS). Ante cualquier duda de estructura de datos o de respuesta, **se respeta ese documento**; `PRD.md` y `ROADMAP.md` derivan de él. Las fases pendientes están en `ROADMAP.md`.

### Contrato de la API
- Prefijo global `/api/v1`. Documentación Scalar en `/docs` y OpenAPI en `/docs/openapi.json` (fuera del prefijo).
- Éxito: `{ "success": true, "data": ... }`. Lo aplica `ResponseEnvelopeInterceptor` (global, vía `APP_INTERCEPTOR`): los controladores devuelven el objeto en camelCase y el interceptor lo convierte a **snake_case**. No envolver ni convertir a mano. Respuestas 204 sin cuerpo.
- Error: `{ "success": false, "statusCode", "error", "message", "path", "timestamp" }` (`HttpExceptionFilter`). Validación = 422, no autenticado = 401, no encontrado = 404, conflicto/reuso de QR o cupón = 409.
- Los **campos de entrada también son snake_case** (`password_confirmation`, `refresh_token`, `reward_id`...). Los esquemas Zod definen esas claves tal cual.
- Terminología: siempre **PUNTOS** (`points_balance`, `points_cost`); nunca "Eco-Puntos".
- Canje: `POST /redemptions` (no `/rewards/redeem`). Columna `qr_signature` (no `qr_hmac`).

### Autenticación
- `@nestjs/authentication`: guard **global**; toda ruta es protegida salvo las marcadas con `@Public()`. Usuario actual con `@CurrentUser() user: UserRow`.
- Access JWT de 15 min + refresh token opaco persistido en Postgres (`refresh_tokens`, `revoked_refresh_families`). El logout sin `refresh_token` revoca todas las sesiones.
- Contraseñas con `PasswordHasher` de la librería (scrypt); nunca devolver `password`. `AUTH_SECRET` debe tener ≥32 caracteres.
- **Administradores:** `users.is_admin` (`null` por defecto). Se definen en `.env` con `ADMIN_EMAILS` + `ADMIN_PASSWORD` (≥12, común a todos) y se sincronizan al arrancar (`modules/admin`): alta/promoción, contraseña restablecida y baja si el correo se quita. Toda ruta `/admin/*` lleva `@UseGuards(AdminGuard)` en el controlador. Nunca registrar correos ni contraseñas de admins; ningún endpoint fija `is_admin`.
- Throttling con `@nestjs/throttler`: global 120/min; login 10/min (`@Throttle` por ruta).

### Datos y transacciones
- Drizzle ORM. Cambios de esquema en `src/core/database/schema/index.ts` + `bun run db:generate` (genera migración en `src/core/database/migrations/`, no editar a mano). Renombres de columna piden confirmación interactiva en drizzle-kit.
- Canjes y entregas van dentro de `db.transaction`; el canje bloquea al usuario con `SELECT ... FOR UPDATE`. `point_transactions` es historial inmutable (solo inserts).
- `qr_session_token` de entregas es único; `unique_uuid` y `coupon_code` de canjes también.

### Documentación (Scalar) por variables de entorno
- `DOCS_PUBLIC=true` → libre. Si no, HTTP Basic con `DOCS_USER` / `DOCS_PASSWORD` (obligatorias en ese caso; la app no arranca sin ellas). Código en `src/core/docs/setup-docs.ts`; el nombre mostrado sale de `APP_NAME`.
- **Todo endpoint nuevo se documenta** con un `<modulo>.docs.ts` (summary, description, ejemplos de request/response/errores) usando los helpers de `src/core/docs/openapi.helpers.ts`; ver `src/core/docs/README.md`. Un e2e verifica que cada operación tenga resumen, descripción, tag y ejemplos.

### Logging
- Siempre el `Logger` de NestJS (`new Logger(Clase.name)`), nunca `console.log`. Una línea por petición con `x-request-id`; ver `src/core/logging/README.md`.
- **Nunca** registrar contraseñas, tokens, emails, cuerpos ni query strings. Eventos de negocio en `log`, rechazos esperados en `warn`, fallos inesperados en `error`.

### Operación (instancia única + solo PostgreSQL)
- **No hay Redis.** Tareas periódicas con `@nestjs/schedule` dentro del proceso (`modules/maintenance`), cada una atómica e idempotente. Caché solo en memoria (`core/cache`) y solo para datos **globales** (catálogo, estaciones); nunca por usuario. Lo que deba sobrevivir a un reinicio va en Postgres (p. ej. `idempotency_keys`).
- Canje con `Idempotency-Key` opcional; cupones/QR caducan a `REDEMPTION_TTL_DAYS` (30) sin devolver PUNTOS.
- `/health` y `/ready` fuera de `/api/v1` y sin envelope. Despliegue: `Dockerfile`, `docker-compose.yml`, `docs/DEPLOY.md`; migraciones al arrancar con `core/database/migrate.ts`.

### Panel de administración y configuración editable
- El panel React vive en `admin/` (paquete propio) y el backend lo sirve en `/admin` (`core/http/admin-ui.ts`). Detalles y reglas en `admin/README.md`.
- Valores de negocio **editables** (tarifas de PUNTOS, multiplicador de lluvia, caducidad, reglas sector→zona) están en Postgres y se leen con `SettingsService` (caché en memoria que se invalida al escribir); no vuelvas a fijarlos en el código. Los defaults del código solo son respaldo y semilla.
- Toda mutación de `/admin/*` va en transacción, **audita** con `recordAudit` (`core/database/audit.ts`) e invalida la caché que toque. Las rutas `/admin/*` llevan `AdminGuard` en el controlador.
- En respuestas, **no uses claves de enum como claves de objeto** (`{ PET: … }`): el envelope las pasa a minúsculas. Usa listas (`[{ material: 'PET', … }]`).

### Estructura del código
- `src/modules/<dominio>/` = **negocio**. Subcarpetas por rol: `controllers/`, `services/`, `repositories/`, `schemas/` (Zod), `providers/`, `stores/`, `utils/`; el `*.module.ts` en la raíz del módulo. Solo se crean las carpetas que se usan.
- `src/core/` = **configuración general y transversal**: `config/` (env), `database/` (módulo, esquema, migraciones, seed), `common/` (filtros, interceptores, guards), `docs/`. Los módulos de negocio pueden importar de `core/`, nunca al revés.
- Imports relativos terminan en `.js`. Un módulo no importa los internos de otro salvo repositorios exportados (p. ej. `UsersRepository` de `auth`).

### Build, tests y calidad
- Build con **SWC** (`nest-cli.json`, `typeCheck: true`). `bun run build`, `bun run lint`.
- Tres niveles de prueba; cada cambio de lógica debe llevar tests en el nivel que corresponda:
  - **Unitarias** (`bun run test`): `src/**/*.spec.ts` junto al código, con dobles (`vi.fn()`). Servicios, controladores (delegación), schemas, utilidades, filtros, interceptores.
  - **Integración** (`bun run test:integration`): `test/integration/*.int-spec.ts`. Repositorios, stores y servicios contra **SQL real** con PGlite (PostgreSQL en memoria) y las migraciones reales (`test/helpers/test-db.ts`). Aquí van constraints, transacciones y concurrencia.
  - **E2E** (`bun run test:e2e`): `test/e2e/*.e2e-spec.ts`. App completa por HTTP con `createTestApp()` (BD real en memoria). El rate limit está desactivado por defecto; se prueba aparte con `{ throttle: true }`.
  - `bun run test:all` ejecuta las tres. No se necesita Postgres externo.
  - Panel: `bun run admin:test` (Vitest + Testing Library + MSW) y `bun run admin:build`; CI las ejecuta en el job `admin`.
- Las variables de entorno de test están en `test/helpers/setup-env.ts` (deben existir antes de importar `AppModule`).
- Vitest con `vi.fn()`. Estilo de commits: Conventional Commits en español (`feat:`, `fix:`, `docs:`, `test:`).

### Documentación por módulo
- Cada módulo de `src/modules/` y cada carpeta de `src/core/` tiene un `README.md` que explica qué hace, endpoints, archivos y reglas. **Al cambiar un módulo, actualizar su README**; al crear uno nuevo, añadirlo.
