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
| `TRUST_PROXY` | `true` detrás de proxy/balanceador: el rate limit usa la IP real (`X-Forwarded-For`). Defecto `false`. |
| `REDEMPTION_TTL_DAYS` | Días de vigencia de un cupón/QR desde el canje. Defecto 30. |
| `JOBS_ENABLED` / `CACHE_ENABLED` | Apagan las tareas de mantenimiento / la caché en memoria (defecto `true`). |
| `DB_POOL_MAX` | Conexiones máximas a Postgres. Defecto 10. |
| `LOG_LEVEL` / `LOG_FORMAT` | Nivel (`error`…`verbose`) y formato (`json`/`pretty`) del logger. Ver `core/logging`. |
| `WEATHER_MOCK_CONDITION` | Opcional. Fija el clima simulado (`CLEAR`, `CLOUDY`, `LIGHT_RAIN`, `RAIN`, `STORM`). |
| `OPENWEATHER_API_KEY` | Opcional. Activa el clima real de OpenWeather (con fallback al simulado). Secreto: solo en `.env`/entorno. |
| `ADMIN_EMAILS` / `ADMIN_PASSWORD` | Opcionales. Correos (separados por comas) que son administradores y su contraseña común (≥12). Se sincronizan al arrancar: ver `modules/admin`. `ADMIN_PASSWORD` es obligatoria si hay correos. |
| `ADMIN_HTTP_LOG` | Defecto `false`. Activa el logger `ADMIN-HTTP` para los estáticos del panel (`/admin`); no afecta a `/api/v1/admin`. |
| `ADMIN_UI_ENABLED` / `ADMIN_UI_DIR` | Sirven el panel (`admin/dist`) en `/admin`. Defecto `true` y `admin/dist`; sin build no se registra. |
| `VALIDATOR_API_KEY` | Opcional (≥16). Habilita la cabecera `X-Validator-Key` en `PATCH /redemptions/:id/mark-used`. |
| `DOCS_PUBLIC` | `true` = docs abiertas; si no, exige `DOCS_USER` y `DOCS_PASSWORD`. |
