# Módulo `dashboard`

Datos de la pantalla **Inicio** de la app.

## Endpoints (`/api/v1/dashboard`, Bearer)

| Método | Ruta | Descripción |
| --- | --- | --- |
| GET | `/summary` | Saldo en PUNTOS, kg recuperados, envases desviados, `level`, `next_goal`, `quick_rewards` y `recent_deliveries` en una sola llamada. |
| GET | `/pluvial-status` | Clima del sector del usuario (`temperature_c`, `weather_condition`), `rain_bonus_active`, `multiplier` (1.10 o 1) y `message` preventivo. |

## Reglas del resumen

- **`next_goal`**: la recompensa activa más barata que el saldo **aún no alcanza**, con `points_needed` y `progress_pct` (0-100, redondeo hacia abajo). `null` si el saldo cubre todo el catálogo. Una recompensa justo alcanzable ya no es la meta.
- **`quick_rewards`**: hasta 4 recompensas activas que el saldo sí alcanza, de menor a mayor costo.
- **`recent_deliveries`**: las últimas 5 del propio usuario, con estación, items y `rain_bonus_applied`.

## Dependencias

Reutiliza `RewardsRepository`, `DeliveriesRepository` (exportados por sus módulos) y `WeatherService` (módulo `weather`, donde vive la regla del bono). No tiene tablas propias.

## Archivos

`controllers/`, `services/dashboard.service.ts` (`nextGoal` es una función pura exportada), `dashboard.docs.ts`.

## Pruebas

Unitarias junto al código; `test/integration/dashboard.service.int-spec.ts` (SQL real + bono por clima) y `test/e2e/dashboard.e2e-spec.ts`.
