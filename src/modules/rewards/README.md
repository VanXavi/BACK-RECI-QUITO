# Módulo `rewards`

Catálogo de recompensas (solo lectura) personalizado con el estado del usuario.

## Endpoints (`/api/v1/rewards`, Bearer)

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | `/?category=all\|transporte\|comida\|cine` | Recompensas **activas**, de menor a mayor costo. Cada una incluye `user_active_count` (cupones/QR ACTIVOS del usuario de esa recompensa) y `can_afford` (saldo ≥ `points_cost`). |
| GET | `/:id` | Detalle + `locations` (locales válidos en Quito) + `active_redemptions` del usuario. 404 si no existe o está inactiva. |

`original_price` y `promo_price` son USD (números o `null`). El catálogo oficial (Metro, Kobe, KFC, Multicines) lo carga el seed.

## Archivos

`controllers/`, `services/rewards.service.ts` (mapeo y `can_afford`), `repositories/rewards.repository.ts` (conteo agrupado de canjes activos), `schemas/`, `rewards.docs.ts`.

## Pruebas

Unitarias junto al código; `test/integration/rewards.service.int-spec.ts` (SQL real); e2e en `test/e2e/redemptions.e2e-spec.ts`.
