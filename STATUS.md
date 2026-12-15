# STATUS — RECI-QUITO Backend

**Fecha de actualización:** 2026-12-14  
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
