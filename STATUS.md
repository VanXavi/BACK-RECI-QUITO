# STATUS — RECI-QUITO Backend

**Fecha de actualización:** 2026-12-15  
**Estado general:** 🟡 En inicio (scaffold + dependencias instaladas, sin funcionalidad de dominio)

## Resumen ejecutivo

El proyecto está en fase de arranque. Existe la base de NestJS 12 con TypeScript/ESM y Bun, y ya se instalaron las dependencias principales definidas para la v2 (Fastify, Drizzle, auth, Zod, Swagger/Scalar, PostgreSQL driver). La especificación funcional fue documentada en `PRD.md` y el plan de trabajo en `ROADMAP.md`. Aún no se implementan módulos de negocio, esquema de BD ni endpoints de la API.

## Completado

- [x] Proyecto NestJS inicial creado.
- [x] Dependencias instaladas: Zod, Drizzle ORM + `@nestjs/drizzle` + `drizzle-kit`, `pg`, `@nestjs/authentication`, `@nestjs/swagger` + `@scalar/nestjs-api-reference`, Fastify + `@nestjs/platform-fastify`, `@fastify/multipart`, `@fastify/helmet`, `@fastify/compress`, `multer`.
- [x] Limpieza del starter (`AppController`/`AppService` removidos, `AppModule` mínimo).
- [x] Documentación base creada: `README.md`, `PRD.md`, `ROADMAP.md`, `STATUS.md`.

## En progreso

- [ ] Ninguna implementación de código en curso en este momento.

## Pendiente (próximo)

1. Configurar bootstrap Fastify en `src/main.ts` (`/api/v1`, CORS, helmet/compress/multipart).
2. Configurar conexión Drizzle/PostgreSQL y esquema de base de datos.
3. Crear migraciones y seed (18 puntos verdes, 4 recompensas, usuario Iván con 240 PUNTOS).
4. Implementar Auth + Perfil.
5. Implementar Recycling (stations/deliveries) y luego Rewards/Redemptions/Dashboard.

## Decisiones técnicas vigentes

- Moneda de dominio: **PUNTOS**.
- API prefijo: `/api/v1`.
- ORM: Drizzle + PostgreSQL.
- Validación: Zod / Standard Schema (compatible con NestJS).
- Adapter HTTP objetivo: Fastify.
- Canjes: transaccionales, con bloqueo pesimista y códigos/QR irrepetibles.

## Riesgos / notas

- `src/main.ts` aún usa bootstrap por defecto (Express por defecto del starter) y no configura Fastify/CORS/prefijo global.
- `@nestjs/platform-express` sigue instalado; se debe alinear el adapter al configurar Fastify.
- No hay esquema/migraciones/seed de BD todavía.
- No hay endpoints de negocio implementados ni pruebas de dominio.
- La regla de clima/bono pluvial requiere definir fuente (mock inicial o integración externa).

## Definición de "listo" para MVP

- Endpoints del PRD implementados bajo `/api/v1`.
- BD migrada y seed cargada.
- Flujo completo probado: registro → login → ver estaciones → registrar entrega → canjear recompensa → consultar/validar canje.
- Errores con formato uniforme y validaciones activas.

## Actualización — Fase 2 completada (Auth y perfil)

- `AuthModule`: `POST /auth/register|login|refresh|logout` (login con throttling 5/min), JWT access 15m + refresh opaco en BD (`DrizzleRefreshTokenStore`).
- `UserModule`: `GET/PUT /user/profile` (saldo, métricas, cupones activos, nivel por kg; cambio de contraseña revoca todas las sesiones).
- Guard global de autenticación: rutas protegidas por defecto, `@Public()` para las abiertas.
- Migración `0001` (tablas de refresh tokens). El seed ahora hashea con `PasswordHasher` (re-ejecutar `db:seed` en BD existentes; el hash SHA-256 anterior no sirve para login).
- Tests: unitarios (auth service, schemas, nivel) y e2e con repositorio/BD simulados. Próximo: Fase 3 (puntos verdes y entregas).

## Actualización — Fase 3 completada (Puntos verdes y entregas)

- `RecyclingModule`: `GET /recycling/stations` (zona, distancia Haversine), `GET /recycling/stations/:id`, `POST /recycling/deliveries` (transaccional, token firmado de un solo uso, bono por lluvia vía `PluvialBonusProvider`) y `GET /recycling/deliveries` (paginado, filtro por material).
- Tests: unitarias, integración (SQL real: concurrencia, rollback, ledger) y e2e. Próximo: Fase 4 (recompensas y canjes).

## Actualización — Fase 4 completada (Recompensas y canjes)

- `RewardsModule`: `GET /rewards` (categoría, `user_active_count`, `can_afford`) y `GET /rewards/:id` (locales + cupones activos).
- `RedemptionsModule`: `POST /redemptions` (transaccional con `FOR UPDATE`, QR firmado o cupón de 10 caracteres), `GET /redemptions`, `GET /redemptions/:id`, `PATCH /redemptions/:id/mark-used` (atómico, 409 al reusar; dueño o validador con `X-Validator-Key`).
- Migración `0003` (`rewards.locations`). Tests de concurrencia: doble canje, saldo insuficiente, escaneos simultáneos.
- Próximo: Fase 5 (dashboard y bono pluvial real).

## Actualización — Fase 5 completada (Dashboard e impacto pluvial)

- `DashboardModule`: `GET /dashboard/summary` (saldo, impacto, nivel, meta dinámica, recompensas rápidas, últimas entregas) y `GET /dashboard/pluvial-status`.
- `WeatherModule`: regla del bono por lluvia (+10 % con llovizna/lluvia/tormenta) con fuente de clima intercambiable (hoy simulada). Las entregas ya no dependen de un interruptor global sino del clima del sector del usuario.
- Próximo: Fase 6 (documentación, calidad y despliegue).

## Actualización — Operación y robustez (instancia única + PostgreSQL)

- Health checks (`/health`, `/ready`), cierre ordenado con cierre del pool, `TRUST_PROXY`.
- Jobs en proceso (`@nestjs/schedule`): caducidad de canjes (30 días, sin devolver PUNTOS), limpieza de refresh tokens y de claves de idempotencia.
- Caché en memoria (catálogo 60 s, estaciones 5 min), solo datos globales.
- `Idempotency-Key` opcional en `POST /redemptions` (tabla `idempotency_keys`, migración 0004).
- `Dockerfile`, `docker-compose.yml`, CI de GitHub Actions y `docs/DEPLOY.md`.
- Sin Redis: si algún día hay más de una instancia, la caché, los jobs y el rate limit deben pasar a un almacén compartido.

## Actualización — Base de administradores

- `users.is_admin` (`null` por defecto, migración 0005). Los administradores salen de `ADMIN_EMAILS` + `ADMIN_PASSWORD` (común, ≥12) y se sincronizan al arrancar: alta/promoción, contraseña restablecida si difiere y baja (sin borrar la cuenta) si el correo se quita.
- Módulo `admin`: `AdminGuard`, `GET /admin/me`; `is_admin` en login/registro y `GET /user/profile`. Nada permite fijar el rol por la API.


## Actualización — Panel de administración

- **Configuración editable** (`modules/settings`, migraciones 0006 y 0007 con los valores históricos): tarifas por material, multiplicador de lluvia, caducidad de canjes y reglas sector→zona. Las entregas, el clima y los canjes la leen de Postgres (caché en memoria que se invalida al escribir).
- **API `/api/v1/admin/*`** (18 operaciones): parámetros, zonas con vista previa, estaciones, recompensas, métricas, usuarios, canjes y auditoría (`admin_audit_log`). Todo bajo `AdminGuard`, con límites de validación y auditoría transaccional.
- **Panel** `admin/` (React 19, Vite, TanStack Query, axios, zustand, shadcn, Tailwind 4), servido en `/admin` por Fastify; `Dockerfile` y CI lo construyen y prueban (57 pruebas del panel).
- Pendiente: probar la UI en un navegador real (solo se verificó por pruebas automáticas y llamadas HTTP), gráficas históricas, edición de usuarios.

