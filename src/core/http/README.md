# `core/http`

`fastify-adapter.ts`: `createFastifyAdapter()`, usado por `main.ts` y por los tests. Genera o propaga `x-request-id` (solo si es seguro) y registra los hooks de logging de `core/logging`.
