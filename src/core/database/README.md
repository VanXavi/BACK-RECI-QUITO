# Módulo `database`

Conexión PostgreSQL (`pg` + Drizzle vía `@nestjs/drizzle`, módulo global) y esquema.

- `schema/index.ts` — tablas: `users`, `recycling_stations`, `deliveries`, `delivery_items`, `rewards`, `redemptions`, `point_transactions`, y de auth `refresh_tokens`, `revoked_refresh_families`.
- `migrations/` — generadas por drizzle-kit; no editar a mano.
- `seed-data.ts` — los 18 puntos verdes (datos puros, testeados).
- `seed.ts` — 18 puntos verdes, 4 recompensas oficiales y usuario de prueba (`ivan@reciquito.ec` / `ReciQuito123!`, 240 PUNTOS).

Comandos: `bun run db:generate`, `db:migrate`, `db:seed`.
