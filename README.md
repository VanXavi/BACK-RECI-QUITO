# RECI-QUITO Backend

API REST de **RECI-QUITO** (Quito, Ecuador) para la app móvil React Native / Expo: ciudadanos reciclan en 18 puntos verdes, ganan **PUNTOS** y los canjean por recompensas con QR/cupones irrepetibles.

> Contrato funcional: [`Backend_Especificaciones.md`](./Backend_Especificaciones.md). Terminología oficial: **PUNTOS**.

## Stack

NestJS 12 · Fastify · TypeScript ESM · PostgreSQL + Drizzle · `@nestjs/authentication` (JWT + refresh) · Zod · OpenAPI + Scalar · SWC · Vitest · Bun

## Módulos

| Módulo | Estado | Qué hace |
| --- | --- | --- |
| [`auth`](./src/modules/auth/README.md) | ✅ | Registro, login, refresh, logout |
| [`user`](./src/modules/user/README.md) | ✅ | Perfil, métricas y nivel |
| [`common`](./src/core/common/README.md) | ✅ | Formato de respuestas y errores |
| [`config`](./src/core/config/README.md) | ✅ | Variables de entorno |
| [`database`](./src/core/database/README.md) | ✅ | Esquema, migraciones, seed |
| [`docs`](./src/core/docs/README.md) | ✅ | Scalar + OpenAPI |
| [`logging`](./src/core/logging/README.md) | ✅ | Logger de Nest, request id, log de acceso |
| [`cache`](./src/core/cache/README.md) | ✅ | Caché en memoria de catálogo y estaciones |
| [`recycling`](./src/modules/recycling/README.md) | ✅ | Puntos verdes y entregas |
| [`rewards`](./src/modules/rewards/README.md) | ✅ | Catálogo de recompensas |
| [`redemptions`](./src/modules/redemptions/README.md) | ✅ | Canjes, QR/cupones, validación de uso |
| [`dashboard`](./src/modules/dashboard/README.md) | ✅ | Resumen de Inicio y estado pluvial |
| [`weather`](./src/modules/weather/README.md) | ✅ | Clima por sector y regla del bono por lluvia |
| [`health`](./src/modules/health/README.md) | ✅ | Sondas `/health` y `/ready` |
| [`admin`](./src/modules/admin/README.md) | ✅ | Roles y API del panel: `is_admin`, administradores desde `.env`, `AdminGuard`, configuración, catálogo y consultas |
| [`settings`](./src/modules/settings/README.md) | ✅ | Configuración editable: tarifas de PUNTOS, bono de lluvia, caducidad y reglas sector → zona |
| [`admin/`](./admin/README.md) | ✅ | Panel React (Vite + shadcn + TanStack Query), servido en `/admin` |
| [`maintenance`](./src/modules/maintenance/README.md) | ✅ | Tareas periódicas en el proceso (caducidad de canjes, limpieza) |

Avance detallado en [ROADMAP.md](./ROADMAP.md) y [STATUS.md](./STATUS.md).

## Estructura

```text
src/
  main.ts                 # bootstrap Fastify, CORS, helmet, docs
  app.module.ts
  modules/                # NEGOCIO: un módulo por dominio (cada uno con README.md)
    auth/
      controllers/  services/  repositories/  providers/  stores/  schemas/
      auth.module.ts
    user/
      controllers/  services/  schemas/  utils/
      user.module.ts
    recycling/            # estaciones y entregas (ver su README)
  core/                   # CONFIGURACIÓN GENERAL y piezas transversales
    config/               # validación de env (Zod)
    database/             # módulo Drizzle, esquema, migraciones, seed
    common/               # filtro de errores, interceptor de respuesta
    docs/                 # OpenAPI + Scalar
test/
  e2e/                    # app completa sobre PostgreSQL en memoria (*.e2e-spec.ts)
  integration/            # repositorios/servicios contra SQL real (*.int-spec.ts)
  helpers/                # createTestApp, createTestDb, setup de env
```

Las pruebas unitarias viven junto al código (`*.spec.ts`).

## Puesta en marcha

```bash
bun install
cp .env.example .env      # ajustar DATABASE_URL, AUTH_SECRET (≥32 chars), DOCS_*
bun run db:migrate
bun run db:seed
bun run start:dev         # http://localhost:3000/api/v1
```

Documentación interactiva: `http://localhost:3000/docs` (libre con `DOCS_PUBLIC=true`; si no, usuario/contraseña de `DOCS_USER`/`DOCS_PASSWORD`).

## Scripts

| Script | Uso |
| --- | --- |
| `start:dev` / `start:prod` | Desarrollo con watch / producción (`bun run build` antes) |
| `build` | Compila con SWC + type-check |
| `test` / `test:integration` / `test:e2e` | Unitarias / integración / e2e |
| `test:all` / `test:cov` | Las tres suites / cobertura unitaria |
| `lint` | oxlint |
| `db:generate` / `db:migrate` / `db:seed` | Migraciones y datos iniciales |

## Convenciones de la API

- Prefijo `/api/v1`; éxito `{ "success": true, "data": ... }`, error `{ "success": false, "statusCode", "error", "message", ... }`.
- Claves de entrada y salida en **snake_case**.
- Rutas protegidas por defecto (Bearer); públicas con `@Public()`.

Reglas completas para quien desarrolle (o un agente): [AGENTS.md](./AGENTS.md). Producto: [PRD.md](./PRD.md).

## Reglas clave del dominio

- Un usuario puede canjear la misma recompensa varias veces; cada canje es una fila independiente.
- QR Metro: `RQ-METRO|{redemption_id}|{unique_uuid}|{hmac_12_chars}`; cupón: 10 caracteres (8 letras sin `0,1,O,I` + 2 números), único en BD.
- Canje transaccional con `SELECT ... FOR UPDATE`; un QR/cupón usado responde 409.
