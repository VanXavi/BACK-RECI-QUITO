# Despliegue (instancia única + PostgreSQL)

Pensado para **una sola instancia** de la API y una base PostgreSQL. No usa Redis: las tareas de mantenimiento y la caché viven en el proceso. Si algún día hay más de una instancia, esas dos piezas (y el rate limit) deben pasar a un almacén compartido.

## Con Docker

```bash
export POSTGRES_PASSWORD=... AUTH_SECRET="$(openssl rand -hex 32)" DOCS_USER=admin DOCS_PASSWORD=...
docker compose up -d --build
```

La imagen aplica las migraciones pendientes al arrancar (`dist/core/database/migrate.js`, idempotente) y luego inicia la API. `docker compose stop` envía SIGTERM: la API termina las peticiones en curso y cierra el pool antes de salir (`stop_grace_period: 20s`).

## Sin Docker

```bash
bun install --frozen-lockfile && bun run build
bun run start:prod        # migra y arranca en 0.0.0.0:$PORT
```

## Variables

Las de `.env.example`. Obligatorias: `DATABASE_URL`, `AUTH_SECRET` (≥ 32 caracteres) y, salvo `DOCS_PUBLIC=true`, `DOCS_USER` y `DOCS_PASSWORD`. Para producción además:

| Variable | Para qué |
| --- | --- |
| `TRUST_PROXY=true` | Si hay nginx o un balanceador delante: el rate limit usa la IP real del cliente. |
| `VALIDATOR_API_KEY` | Clave del validador de cupones (≥ 16 caracteres). Sin ella el validador queda desactivado. |
| `LOG_LEVEL` / `LOG_FORMAT` | Por defecto `log` y JSON en producción. |
| `REDEMPTION_TTL_DAYS` | Caducidad de cupones/QR (30). |
| `ADMIN_EMAILS` / `ADMIN_PASSWORD` | Administradores del panel: correos separados por comas y una contraseña común (≥ 12). Se crean/promueven al arrancar y los correos que quites pierden el rol. Usa una contraseña propia y no la subas al repositorio. |
| `SEED_ON_START` / `SEED_DEMO_USER` | El contenedor siembra estaciones y recompensas si faltan (nunca pisa ediciones). `SEED_ON_START=false` lo omite; el usuario demo no se crea en producción salvo `SEED_DEMO_USER=true`. |
| `ADMIN_UI_ENABLED` / `ADMIN_UI_DIR` | El panel (`/admin`) lo construye el `Dockerfile` (`admin/dist`). `false` lo desactiva. |
| `DB_POOL_MAX` | Conexiones máximas a Postgres (10). |

## Copias de seguridad

`point_transactions` es el historial contable de PUNTOS: respáldalo. Ejemplo diario con cron del servidor:

```bash
docker compose exec -T db pg_dump -U reciquito reciquito | gzip > backup-$(date +%F).sql.gz
```

## Comprobaciones

`GET /health` (liveness) y `GET /ready` (readiness, consulta la base) sin autenticación.
