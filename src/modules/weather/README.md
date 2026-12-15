# Módulo `weather`

Clima por sector y **regla del bono por lluvia**. No expone endpoints: lo consumen `dashboard` (estado pluvial) y `recycling` (cálculo de PUNTOS de cada entrega), de modo que lo que muestra la app es exactamente lo que se aplica.

## Regla

- El **sector** del usuario (texto libre, p. ej. «Sector Yavirac · Quito») se asigna a una zona NORTE/CENTRO/SUR/VALLES por palabras clave (`utils/sector.ts`); sin pistas → CENTRO.
- Condiciones: `CLEAR`, `CLOUDY`, `LIGHT_RAIN`, `RAIN`, `STORM`. Con `LIGHT_RAIN`, `RAIN` o `STORM` el bono está activo: `rain_bonus_active = true`, `multiplier = 1.10` (+10 % de PUNTOS). Si no, `1`.
- `RAIN_BONUS_ACTIVE=true` **fuerza** el bono aunque no llueva (campañas, demos); el mensaje lo aclara.

## Fuente del clima (`WeatherProvider`)

Contrato abstracto en `providers/weather.provider.ts`. Hoy `MockWeatherProvider`: clima **simulado y determinista** por zona y bloque de 3 horas (hora de Quito, UTC-5), con más lluvia por la tarde y temperaturas plausibles del altiplano (valles más cálidos; la lluvia enfría 2 °C). Para fijarlo: `WEATHER_MOCK_CONDITION=RAIN` (útil en demos y tests; el `source` pasa a `mock:forced`).

**Clima real (OpenWeather):** con `OPENWEATHER_API_KEY` definida, `weather.module.ts` usa `OpenWeatherProvider` (`providers/openweather-weather.provider.ts`): una consulta por zona a `/data/2.5/weather` con coordenadas representativas de Norte/Centro/Sur/Valles, caché en memoria de 10 min, timeout de 3 s y, si falla, el simulado (`source: mock:fallback`). Si además se fija `WEATHER_MOCK_CONDITION`, manda el simulado. La clave nunca se registra en logs. Mapeo: 2xx→STORM, 3xx y 500/520→LIGHT_RAIN, resto de 5xx→RAIN, 800/801→CLEAR, el resto→CLOUDY.

**Para integrar otro proveedor** (Open-Meteo, INAMHI…): crear otra clase que extienda `WeatherProvider`, devolver `{ temperatureC, condition, precipitationMm, source }` y cambiar el `useClass` en `weather.module.ts`. Nada más cambia.

## Archivos

`services/weather.service.ts` (regla, mensajes en español, `RAIN_BONUS_MULTIPLIER`), `providers/`, `utils/sector.ts`, `weather.module.ts`.

## Pruebas

Unitarias junto al código (zona, simulación, regla del bono); el comportamiento extremo a extremo está en `test/integration/dashboard.service.int-spec.ts` y `test/e2e/dashboard.e2e-spec.ts`.
