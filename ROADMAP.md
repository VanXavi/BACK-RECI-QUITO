# ROADMAP â€” RECI-QUITO Backend

Plan de implementaciÃ³n por fases. Basado en `PRD.md`.

## Fase 0 â€” Base del proyecto (completada)

- [x] Scaffold NestJS 12 + TypeScript (ESM).
- [x] Instalar dependencias base (Fastify, Drizzle, nestjs-drizzle, nestjs-authentication, Zod, Swagger/Scalar, pg, helmet/compress/multipart).
- [x] Definir documentaciÃ³n inicial (`README.md`, `PRD.md`, `ROADMAP.md`, `STATUS.md`).

## Fase 1 — Fundaciones técnicas (completada)

- [x] Configurar `main.ts` con `FastifyAdapter`, prefijo global `/api/v1`, CORS para Expo.
- [x] Registrar `helmet`, `compress` y multipart en Fastify.
- [x] Configurar validación global (Zod / `StandardSchemaValidationPipe`) y formato de errores uniforme (filtro global).
- [x] Configurar variables de entorno (`@nestjs/config` o esquema Zod de env) y `.env.example`.
- [x] Integrar `@nestjs/drizzle` + conexión PostgreSQL (`pg`) y estructura `src/core/database/`.
- [x] Definir esquema Drizzle para tablas del PRD (users, stations, deliveries, delivery_items, rewards, redemptions, point_transactions).
- [x] Configurar Drizzle Kit (migraciones) y scripts (`db:generate`, `db:migrate`, `db:seed`).
- [x] Crear seed inicial: 18 puntos verdes, 4 recompensas oficiales, usuario de prueba (Iván, 240 PUNTOS).

**Commits:** `57277ce`, `3ebd789`, `f1dae26`

## Fase 2 â€” AutenticaciÃ³n y perfil (completada)

- [x] Implementar `AuthModule` con `@nestjs/authentication`.
- [x] `POST /api/v1/auth/register` (registro + token Bearer).
- [x] `POST /api/v1/auth/login` (login + rate limit con `@nestjs/throttler`).
- [x] `POST /api/v1/auth/logout` (revocaciÃ³n de token).
- [x] `GET /api/v1/user/profile` (perfil, saldo, mÃ©tricas, cupones activos, nivel).
- [x] `PUT /api/v1/user/profile` (actualizaciÃ³n de nombre/sector/contraseÃ±a).
- [x] Guards/decoradores para rutas pÃºblicas y protegidas.
- [x] Pruebas unitarias/e2e de auth y perfil.

**Notas:** JWT access (15m) + refresh opaco persistido en Postgres (`refresh_tokens`, `revoked_refresh_families`); logout revoca la familia del refresh token. Se añadió `POST /auth/refresh`. `AUTH_SECRET` ahora exige ≥32 caracteres.

## Fase 3 — Puntos verdes y entregas (completada)

- [x] Implementar `RecyclingModule` (stations + deliveries).
- [x] `GET /api/v1/recycling/stations` (lista, filtros `zone`, `lat/lng`, distancia Haversine).
- [x] `GET /api/v1/recycling/stations/:id`.
- [x] `POST /api/v1/recycling/deliveries` (validar `qr_session_token`, calcular peso/envases/puntos, transacciÃ³n).
- [x] Registrar `delivery_items` y `point_transactions` (EARN_DELIVERY / EARN_RAIN_BONUS).
- [x] Actualizar acumulados del usuario (`points_balance`, `total_kg_recovered`, `total_containers_diverted`).
- [x] `GET /api/v1/recycling/deliveries` (historial paginado, filtro por material).
- [x] Pruebas de cÃ¡lculo pluvial y transaccionalidad.

**Notas:** `qr_session_token` = `RQ-DEP|{station_code}|{nonce}|{hmac_12}` (HMAC con `AUTH_SECRET`, un solo uso). Constantes de envases y PUNTOS por kg en `utils/delivery-rules.ts`. El bono por lluvia se obtiene vía `PluvialBonusProvider` (hoy `RAIN_BONUS_ACTIVE`; la Fase 5 lo conecta al clima).

## Fase 4 — Recompensas y canjes (completada)

- [x] Implementar `RewardsModule` y `RedemptionsModule`.
- [x] `GET /api/v1/rewards` (catÃ¡logo, filtro categorÃ­a, `user_active_count`, `can_afford`).
- [x] `GET /api/v1/rewards/:id` (detalle + cupones activos del usuario).
- [x] `POST /api/v1/redemptions` (canje transaccional con `SELECT ... FOR UPDATE`).
- [x] GeneraciÃ³n QR irrepetible (UUID v4 + HMAC SHA-256, payload `RQ-METRO|...`).
- [x] GeneraciÃ³n cupÃ³n alfanumÃ©rico Ãºnico (10 chars, sin `0,1,O,I`).
- [x] `GET /api/v1/redemptions` (filtros `status`, `reward_id`).
- [x] `GET /api/v1/redemptions/:id`.
- [x] `PATCH /api/v1/redemptions/:id/mark-used` (idempotencia/conflicto 409).
- [x] Pruebas de concurrencia (doble canje, saldo insuficiente, QR reutilizado).

**Notas:** `rewards.locations` (jsonb, migración `0003`) alimenta «locales válidos». Saldo insuficiente = 422. `mark-used` acepta Bearer del dueño o `X-Validator-Key` (`VALIDATOR_API_KEY`, solo en esa ruta). Los canjes no caducan por defecto (`expires_at` nulo).

## Fase 5 — Dashboard e impacto pluvial (completada)

- [x] Implementar `DashboardModule`.
- [x] `GET /api/v1/dashboard/summary` (saldo, kg, envases, meta, recompensas rÃ¡pidas, Ãºltimas entregas).
- [x] `GET /api/v1/dashboard/pluvial-status` (clima sector, `rain_bonus_active`, multiplicador 1.10x, mensaje).
- [x] Definir fuente/regla de clima (mock inicial o proveedor externo) y encapsular en servicio.
- [x] Pruebas de agregaciones y reglas de bono por lluvia.

**Notas:** la regla del bono vive en el módulo `weather` (`WeatherService`) y la usan tanto el dashboard como las entregas. Clima simulado determinista por zona/hora (`WeatherProvider` intercambiable; `WEATHER_MOCK_CONDITION` lo fija). `RAIN_BONUS_ACTIVE` ahora **fuerza** el bono.

## Fase 6 â€” DocumentaciÃ³n, calidad y despliegue

- [x] Documentar API con Swagger/Scalar (OpenAPI) y ejemplos de request/response.
- [x] Estandarizar respuestas de Ã©xito/error en todos los endpoints.
- [ ] AÃ±adir pruebas e2e para flujos crÃ­ticos (registroâ†’entregaâ†’canjeâ†’validaciÃ³n).
- [x] Configurar CI (lint, test, build).
- [x] Preparar configuraciÃ³n de producciÃ³n (envs, migraciones, arranque `0.0.0.0`).
- [ ] (Opcional) Integrar NestJS Observe para trazas/mÃ©tricas/logs en producciÃ³n.

**Notas (instancia única + solo PostgreSQL, sin Redis):** CI en `.github/workflows/ci.yml`; `Dockerfile` + `docker-compose.yml` + `docs/DEPLOY.md`; migraciones al arrancar (`core/database/migrate.ts`); `/health` y `/ready`; cierre ordenado y `TRUST_PROXY`; jobs en proceso (`maintenance`), caché en memoria (`core/cache`), caducidad de canjes a 30 días e `Idempotency-Key` en `POST /redemptions`. **Panel admin:** hecho. Roles (`is_admin`, `ADMIN_EMAILS`/`ADMIN_PASSWORD`), configuración editable (`settings`), API `/admin/*` auditada y panel React en `admin/` servido en `/admin`. Pendiente: e2e del recorrido completo registro→entrega→canje→validación y, opcional, NestJS Observe.

## Hitos de aceptaciÃ³n

1. **MVP API:** auth + perfil + estaciones + entregas + recompensas + canje + redemptions.
2. **MVP confiable:** pruebas de concurrencia y errores estandarizados pasando.
3. **Integrable con Expo:** CORS, formato JSON estable, OpenAPI publicado, seed cargado.

