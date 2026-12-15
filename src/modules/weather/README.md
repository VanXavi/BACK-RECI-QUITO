# Módulo `weather`

Clima por sector y **regla del bono por lluvia**. No expone endpoints: lo consumen `dashboard` (estado pluvial) y `recycling` (cálculo de PUNTOS de cada entrega), de modo que lo que muestra la app es exactamente lo que se aplica.

## Regla

- El **sector** del usuario (texto libre, p. ej. «Sector Yavirac · Quito») se asigna a una zona NORTE/CENTRO/SUR/VALLES por palabras clave (`utils/sector.ts`); sin pistas → CENTRO.
- Condiciones: `CLEAR`, `CLOUDY`, `LIGHT_RAIN`, `RAIN`, `STORM`. Con `LIGHT_RAIN`, `RAIN` o `STORM` el bono está activo: `rain_bonus_active = true`, `multiplier = 1.10` (+10 % de PUNTOS). Si no, `1`.
- `RAIN_BONUS_ACTIVE=true` **fuerza** el bono aunque no llueva (campañas, demos); el mensaje lo aclara.

## Fuente del clima (`WeatherProvider`)

Contrato abstracto en `providers/weather.provider.ts`. Hoy `MockWeatherProvider`: clima **simulado y determinista** por zona y bloque de 3 horas (hora de Quito, UTC-5), con más lluvia por la tarde y temperaturas plausibles del altiplano (valles más cálidos; la lluvia enfría 2 °C). Para fijarlo: `WEATHER_MOCK_CONDITION=RAIN` (útil en demos y tests; el `source` pasa a `mock:forced`).

**Para integrar un proveedor real** (Open-Meteo, INAMHI…): crear otra clase que extienda `WeatherProvider`, devolver `{ temperatureC, condition, precipitationMm, source }` y cambiar el `useClass` en `weather.module.ts`. Nada más cambia.

## Archivos

`services/weather.service.ts` (regla, mensajes en español, `RAIN_BONUS_MULTIPLIER`), `providers/`, `utils/sector.ts`, `weather.module.ts`.

## Pruebas

Unitarias junto al código (zona, simulación, regla del bono); el comportamiento extremo a extremo está en `test/integration/dashboard.service.int-spec.ts` y `test/e2e/dashboard.e2e-spec.ts`.
