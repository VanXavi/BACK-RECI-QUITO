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
| `RAIN_BONUS_ACTIVE` | `true` **fuerza** el bono ×1.10 aunque no llueva (campañas/demos). Por defecto el bono sigue al clima del sector. |
| `LOG_LEVEL` / `LOG_FORMAT` | Nivel (`error`…`verbose`) y formato (`json`/`pretty`) del logger. Ver `core/logging`. |
| `WEATHER_MOCK_CONDITION` | Opcional. Fija el clima simulado (`CLEAR`, `CLOUDY`, `LIGHT_RAIN`, `RAIN`, `STORM`). |
| `VALIDATOR_API_KEY` | Opcional (≥16). Habilita la cabecera `X-Validator-Key` en `PATCH /redemptions/:id/mark-used`. |
| `DOCS_PUBLIC` | `true` = docs abiertas; si no, exige `DOCS_USER` y `DOCS_PASSWORD`. |
