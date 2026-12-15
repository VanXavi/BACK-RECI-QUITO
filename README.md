# RECI-QUITO Backend

API REST del sistema **RECI-QUITO** (Quito, Ecuador) para la app móvil React Native / Expo. Gestiona autenticación, perfil ciudadano, puntos verdes, entregas de reciclaje, cálculo de impacto pluvial, recompensas y canjes con códigos/QR irrepetibles.

## Stack

- **Runtime:** Node.js 22 LTS + TypeScript (ESM estricto)
- **Framework:** NestJS 12 + Fastify (`@nestjs/platform-fastify`)
- **Base de datos:** PostgreSQL 16+ con Drizzle ORM (`drizzle-orm` + `@nestjs/drizzle`)
- **Autenticación:** `@nestjs/authentication` (Bearer token)
- **Validación:** Zod (Standard Schema / `StandardSchemaValidationPipe`)
- **Documentación API:** OpenAPI (`@nestjs/swagger`) + Scalar (`@scalar/nestjs-api-reference`)
- **HTTP/Seguridad:** `@fastify/helmet`, `@fastify/compress`, `@fastify/multipart`
- **Paquete/runner:** Bun

> Terminología oficial del dominio: **PUNTOS** (no "Eco-Puntos").

## Módulos de dominio (objetivo)

- `Auth` — registro, login, logout, sesión Bearer.
- `Users` — perfil, saldo y métricas de impacto.
- `Dashboard` — resumen de inicio y estado pluvial/bono por lluvia.
- `Recycling` — 18 puntos verdes de Quito y registro/historial de entregas.
- `Rewards` — catálogo de recompensas (transporte, comida, cine).
- `Redemptions` — canjes múltiples, cupones/QR irrepetibles y validación de uso.

## Estructura del proyecto

```text
src/
  main.ts
  app.module.ts
  database/        # (planificado) esquema Drizzle, migraciones, seed
  modules/         # (planificado) módulos por dominio
test/
```

## Requisitos

- Bun instalado
- PostgreSQL 16+ en ejecución
- Node.js 22+ (compatible con el toolchain del proyecto)

## Configuración

1. Instalar dependencias:

```bash
bun install
```

2. Crear archivo `.env` en la raíz (ejemplo base):

```env
# App
PORT=3000
NODE_ENV=development

# Database
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/reci_quito

# Auth
AUTH_SECRET=change-me
```

3. Ejecutar migraciones y seed (cuando estén configurados):

```bash
bun x drizzle-kit migrate
bun run db:seed
```

## Ejecución

```bash
# desarrollo (watch)
bun run start:dev

# desarrollo
bun run start

# producción
bun run build
bun run start:prod
```

La API se expone con prefijo global `/api/v1` (configuración objetivo del proyecto).

## Pruebas

```bash
# unitarias
bun run test

# e2e
bun run test:e2e

# cobertura
bun run test:cov
```

## Documentación del producto

- [PRD.md](./PRD.md) — requisitos de producto y especificación funcional.
- [ROADMAP.md](./ROADMAP.md) — plan de implementación por fases.
- [STATUS.md](./STATUS.md) — estado actual del proyecto.

## Reglas clave del dominio

- Moneda del sistema: **PUNTOS** (`points_balance`, `points_cost`, etc.).
- Un usuario puede canjear la **misma recompensa múltiples veces**; cada canje crea un registro independiente en `redemptions`.
- Códigos/QR **irrepetibles**:
  - QR (Metro): `RQ-METRO|{redemption_id}|{unique_uuid}|{hmac_12_chars}` (UUID v4 + HMAC SHA-256).
  - Cupón alfanumérico (KFC/Kobe/Multicines): 10 caracteres (8 letras sin `0,1,O,I` + 2 números), único en BD.
- Canje transaccional con bloqueo pesimista (`SELECT ... FOR UPDATE`) para evitar saldo negativo y colisiones.
- Cobertura inicial: **18 puntos verdes** en Norte, Centro, Sur y Valles de Quito.
