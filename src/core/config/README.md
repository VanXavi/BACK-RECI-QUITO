# `config`

Variables de entorno validadas con Zod en `env.ts` (`validateEnv`, `getEnv`, caché por proceso). La app no arranca si faltan o son inválidas.

| Variable | Descripción |
| --- | --- |
| `PORT` | Puerto (3000). |
| `NODE_ENV` | `development` / `test` / `production`. |
| `DATABASE_URL` | Conexión PostgreSQL (obligatoria). |
| `APP_NAME` | Nombre mostrado en la documentación (`RECI-QUITO`). |
| `CORS_ORIGIN` | `*` o lista separada por comas (Expo). |
| `AUTH_SECRET` | Clave de firma JWT, ≥32 caracteres. |
| `RAIN_BONUS_ACTIVE` | `true` activa el bono ×1.10 en las entregas (provisional hasta la Fase 5). |
| `VALIDATOR_API_KEY` | Opcional (≥16). Habilita la cabecera `X-Validator-Key` en `PATCH /redemptions/:id/mark-used`. |
| `DOCS_PUBLIC` | `true` = docs abiertas; si no, exige `DOCS_USER` y `DOCS_PASSWORD`. |
