# ROADMAP — RECI-QUITO Backend

Plan de implementación por fases. Basado en `PRD.md`.

## Fase 0 — Base del proyecto (completada)

- [x] Scaffold NestJS 12 + TypeScript (ESM).
- [x] Instalar dependencias base (Fastify, Drizzle, nestjs-drizzle, nestjs-authentication, Zod, Swagger/Scalar, pg, helmet/compress/multipart).
- [x] Definir documentación inicial (`README.md`, `PRD.md`, `ROADMAP.md`, `STATUS.md`).

## Fase 1 — Fundaciones técnicas

- [ ] Configurar `main.ts` con `FastifyAdapter`, prefijo global `/api/v1`, CORS para Expo.
- [ ] Registrar `helmet`, `compress` y multipart en Fastify.
- [ ] Configurar validación global (Zod / `StandardSchemaValidationPipe`) y formato de errores uniforme (filtro global).
- [ ] Configurar variables de entorno (`@nestjs/config` o esquema Zod de env) y `.env.example`.
- [ ] Integrar `@nestjs/drizzle` + conexión PostgreSQL (`pg`) y estructura `src/database/`.
- [ ] Definir esquema Drizzle para tablas del PRD (users, stations, deliveries, delivery_items, rewards, redemptions, point_transactions).
- [ ] Configurar Drizzle Kit (migraciones) y scripts (`db:generate`, `db:migrate`, `db:seed`).
- [ ] Crear seed inicial: 18 puntos verdes, 4 recompensas oficiales, usuario de prueba (Iván, 240 PUNTOS).

## Fase 2 — Autenticación y perfil

- [ ] Implementar `AuthModule` con `@nestjs/authentication`.
- [ ] `POST /api/v1/auth/register` (registro + token Bearer).
- [ ] `POST /api/v1/auth/login` (login + rate limit con `@nestjs/throttler`).
- [ ] `POST /api/v1/auth/logout` (revocación de token).
- [ ] `GET /api/v1/user/profile` (perfil, saldo, métricas, cupones activos, nivel).
- [ ] `PUT /api/v1/user/profile` (actualización de nombre/sector/contraseña).
- [ ] Guards/decoradores para rutas públicas y protegidas.
- [ ] Pruebas unitarias/e2e de auth y perfil.

## Fase 3 — Puntos verdes y entregas

- [ ] Implementar `RecyclingModule` (stations + deliveries).
- [ ] `GET /api/v1/recycling/stations` (lista, filtros `zone`, `lat/lng`, distancia Haversine).
- [ ] `GET /api/v1/recycling/stations/:id`.
- [ ] `POST /api/v1/recycling/deliveries` (validar `qr_session_token`, calcular peso/envases/puntos, transacción).
- [ ] Registrar `delivery_items` y `point_transactions` (EARN_DELIVERY / EARN_RAIN_BONUS).
- [ ] Actualizar acumulados del usuario (`points_balance`, `total_kg_recovered`, `total_containers_diverted`).
- [ ] `GET /api/v1/recycling/deliveries` (historial paginado, filtro por material).
- [ ] Pruebas de cálculo pluvial y transaccionalidad.

## Fase 4 — Recompensas y canjes

- [ ] Implementar `RewardsModule` y `RedemptionsModule`.
- [ ] `GET /api/v1/rewards` (catálogo, filtro categoría, `user_active_count`, `can_afford`).
- [ ] `GET /api/v1/rewards/:id` (detalle + cupones activos del usuario).
- [ ] `POST /api/v1/rewards/redeem` (canje transaccional con `SELECT ... FOR UPDATE`).
- [ ] Generación QR irrepetible (UUID v4 + HMAC SHA-256, payload `RQ-METRO|...`).
- [ ] Generación cupón alfanumérico único (10 chars, sin `0,1,O,I`).
- [ ] `GET /api/v1/redemptions` (filtros `status`, `reward_id`).
- [ ] `GET /api/v1/redemptions/:id`.
- [ ] `PATCH /api/v1/redemptions/:id/mark-used` (idempotencia/conflicto 409).
- [ ] Pruebas de concurrencia (doble canje, saldo insuficiente, QR reutilizado).

## Fase 5 — Dashboard e impacto pluvial

- [ ] Implementar `DashboardModule`.
- [ ] `GET /api/v1/dashboard/summary` (saldo, kg, envases, meta, recompensas rápidas, últimas entregas).
- [ ] `GET /api/v1/dashboard/pluvial-status` (clima sector, `rain_bonus_active`, multiplicador 1.10x, mensaje).
- [ ] Definir fuente/regla de clima (mock inicial o proveedor externo) y encapsular en servicio.
- [ ] Pruebas de agregaciones y reglas de bono por lluvia.

## Fase 6 — Documentación, calidad y despliegue

- [ ] Documentar API con Swagger/Scalar (OpenAPI) y ejemplos de request/response.
- [ ] Estandarizar respuestas de éxito/error en todos los endpoints.
- [ ] Añadir pruebas e2e para flujos críticos (registro→entrega→canje→validación).
- [ ] Configurar CI (lint, test, build).
- [ ] Preparar configuración de producción (envs, migraciones, arranque `0.0.0.0`).
- [ ] (Opcional) Integrar NestJS Observe para trazas/métricas/logs en producción.

## Hitos de aceptación

1. **MVP API:** auth + perfil + estaciones + entregas + recompensas + canje + redemptions.
2. **MVP confiable:** pruebas de concurrencia y errores estandarizados pasando.
3. **Integrable con Expo:** CORS, formato JSON estable, OpenAPI publicado, seed cargado.
