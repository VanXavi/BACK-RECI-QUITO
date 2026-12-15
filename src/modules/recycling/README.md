# Módulo `recycling`

Mapa de los 18 Puntos Verdes de Quito y registro/historial de entregas de reciclaje que acreditan **PUNTOS**.

## Endpoints (`/api/v1/recycling`, todos Bearer)

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | `/stations?zone=&status=&lat=&lng=&radius_km=` | Lista estaciones. Con `lat`+`lng` agrega `distance_km` (Haversine en SQL) y ordena por cercanía; `radius_km` (requiere `lat`+`lng`) limita por distancia; `status` filtra por estado. |
| GET | `/stations/:id` | Ficha de una estación (404 si no existe). |
| POST | `/deliveries` | Registra una entrega (transaccional). Cuerpo: `station_id`, `qr_session_token`, `items[{material, weight_kg}]`. |
| GET | `/deliveries?page=&per_page=&material=` | Historial propio paginado, más recientes primero. |

## Reglas de la entrega (`POST /deliveries`)

1. **Token de sesión** `RQ-DEP|{station_code}|{nonce}|{hmac_12}`: firmado con HMAC-SHA256 y `AUTH_SECRET`, debe pertenecer a la estación indicada (422) y es de **un solo uso** (`deliveries.qr_session_token` único → 409). En desarrollo: `bun run dev:station-token ST-001`.
2. La estación debe estar `ONLINE` (409 si `MAINTENANCE`/`FULL`) y aceptar cada material (422).
3. **Envases** = peso / peso unitario, redondeo hacia abajo: PET 25 g, ALUMINUM 14 g, CARDBOARD 100 g (supuesto: el PRD no fija el cartón).
4. **PUNTOS** por kg: PET 12, ALUMINUM 30, CARDBOARD 4 (valores iniciales; viven en `utils/delivery-rules.ts`).
5. **Bono por lluvia** ×1.10 (clima del sector del usuario, ver módulo `weather`): los PUNTOS extra van en un asiento aparte `EARN_RAIN_BONUS`; `points_earned` ya los incluye.
6. Una sola transacción con `SELECT ... FOR UPDATE` sobre el usuario: crea `deliveries` + `delivery_items`, asienta `point_transactions` (con `balance_after`) y actualiza `points_balance`, `total_kg_recovered`, `total_containers_diverted`. Si algo falla, no queda nada a medias.

## Archivos

- `controllers/` — `stations.controller.ts`, `deliveries.controller.ts`.
- `services/` — `stations.service.ts`; `deliveries.service.ts` (la transacción).
- `repositories/` — `stations.repository.ts` (SQL de distancia), `deliveries.repository.ts` (historial).
- `providers/pluvial-bonus.provider.ts` — contrato `PluvialBonusProvider`; `WeatherPluvialBonusProvider` toma el multiplicador del estado pluvial del sector (módulo `weather`).
- `utils/` — `delivery-rules.ts` (cálculo puro y constantes), `session-token.ts`, `issue-token.cli.ts`.
- `schemas/recycling.schemas.ts` — validación Zod de query y cuerpo.
- `recycling.docs.ts` — documentación OpenAPI.

## Pruebas

Unitarias junto al código; integración en `test/integration/{stations.repository,deliveries.service}.int-spec.ts` (SQL real, concurrencia, rollback); e2e en `test/e2e/recycling.e2e-spec.ts`.
