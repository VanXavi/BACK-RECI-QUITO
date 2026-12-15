# PRD — RECI-QUITO Backend (v2.0)

## 1. Resumen

**Producto:** Backend REST para RECI-QUITO, sistema de reciclaje urbano para Quito (DMQ).  
**Cliente principal:** App móvil React Native / Expo (TypeScript).  
**Objetivo:** Gestionar con baja latencia la lógica transaccional de reciclaje, puntos, recompensas, canjes irrepetibles y geolocalización de puntos verdes, incluyendo métricas de prevención de taponamientos pluviales.

## 2. Problema y propuesta de valor

- **Problema:** Falta de incentivos y trazabilidad para reciclar correctamente; residuos que terminan en alcantarillas/quebradas agravan riesgos pluviales.
- **Solución:** Registrar entregas en estaciones inteligentes, convertir reciclaje en **PUNTOS**, permitir canjes de recompensas reales y mostrar impacto ambiental/pluvial al ciudadano.

## 3. Objetivos

- Permitir registro/autenticación de ciudadanos y gestión de su perfil.
- Registrar entregas de reciclaje validadas por sesión QR de máquina.
- Acreditar PUNTOS y métricas de impacto (kg recuperados, envases desviados).
- Mostrar puntos verdes de Quito con estado operativo y proximidad.
- Ofrecer catálogo de recompensas y canjes múltiples con códigos/QR únicos e irrepetibles.
- Exponer dashboard (saldo, meta, historial reciente) y estado pluvial/bono por lluvia.

## 4. Fuera de alcance (v2.0 inicial)

- Panel administrativo web (backoffice).
- Integración real con hardware de máquinas recicladoras (se simula/valida por `qr_session_token`).
- Pasarela de pagos.
- Notificaciones push.
- Integración meteorológica real en tiempo real (puede iniciarse con regla/mock por sector).

## 5. Usuarios y actores

- **Ciudadano (app Expo):** se registra, consulta puntos verdes, recicla, acumula PUNTOS, canjea recompensas y visualiza sus cupones/QR.
- **Validador / sistema externo (torniquete, comercio, máquina):** consume endpoints para validar/marcar canjes como usados o registrar entregas.
- **Backend RECI-QUITO:** fuente de verdad transaccional.

## 6. Reglas de negocio (obligatorias)

### 6.1 Terminología e identidad
- Usar exclusivamente **PUNTOS** en API, DTOs y esquema de BD (`points_balance`, `points_cost`, `points_earned`, `points_spent`).
- No usar el término "Eco-Puntos".

### 6.2 Puntos y saldo
- `points_balance` es entero (default 0), nunca negativo.
- Toda variación de saldo se registra en `point_transactions` (`EARN_DELIVERY`, `EARN_RAIN_BONUS`, `SPEND_REDEMPTION`) con `balance_after`.

### 6.3 Cálculo de impacto pluvial
- Conversión por entrega según material/peso:
  - PET: `envases = weight_kg / 0.025` (25 g por botella).
  - Aluminio: `envases = weight_kg / 0.014` (14 g por lata).
  - Cartón compacto: factor equivalente definido en implementación (documentar constante en código/config).
- Se persiste total por entrega y acumulado del usuario (`total_containers_diverted`, `total_kg_recovered`).

### 6.4 Canjes múltiples e irrepetibles
- Un usuario puede canjear la **misma recompensa N veces** (si tiene saldo), generando N filas independientes en `redemptions`.
- Cada canje tiene identificador criptográfico único; no se reutiliza ni se sobrescribe.

**QR (ej. Metro de Quito, `QR_TICKET`):**
- `unique_uuid`: `crypto.randomUUID()`.
- Firma: HMAC SHA-256 con secreto de app (`AUTH_SECRET` / config).
- `qr_payload`: `RQ-METRO|{redemption_id}|{unique_uuid}|{hmac_12_chars}`.
- Al validar: solo `ACTIVE` se puede marcar `USED`; reuso => conflicto.

**Cupón alfanumérico (`COUPON_CODE`, KFC/Kobe/Multicines):**
- 10 caracteres exactos: 8 letras mayúsculas (excluye `0,1,O,I`) + 2 números (ej. `KOBEQT84MX`).
- Generado con `crypto.randomInt()`, verificado en BD y respaldado por `UNIQUE`.

### 6.5 Concurrencia y consistencia
- Canje dentro de transacción Drizzle (`db.transaction`).
- Bloqueo pesimista del usuario: `SELECT ... FOR UPDATE` sobre `users` antes de descontar saldo.
- Garantiza: sin saldo negativo, sin doble descuento, códigos distintos por petición.

### 6.6 Bono por lluvia
- El dashboard expone `rain_bonus_active` y multiplicador (1.10x) según estado pluvial del sector.
- Si aplica, la entrega registra `rain_bonus_applied` y transacción `EARN_RAIN_BONUS`.

## 7. Modelo de datos (PostgreSQL + Drizzle)

| Tabla | Campos clave |
| --- | --- |
| `users` | `id` (serial PK), `name`, `email` (unique), `password` (hash), `sector`, `points_balance` (int, default 0), `total_kg_recovered` (numeric 8,2), `total_containers_diverted` (int), `avatar_url` |
| `recycling_stations` | `id`, `code`, `name`, `zone` (NORTE/CENTRO/SUR/VALLES), `address`, `latitude` (numeric 10,7), `longitude` (numeric 10,7), `status` (ONLINE/MAINTENANCE/FULL), `fill_percentage` (smallint), `accepted_materials` (jsonb), `schedule` |
| `deliveries` | `id`, `user_id` (FK), `station_id` (FK), `qr_session_token`, `total_weight_kg`, `containers_diverted`, `points_earned`, `rain_bonus_applied` (bool), timestamps |
| `delivery_items` | `id`, `delivery_id` (FK), `material` (PET/ALUMINUM/CARDBOARD), `units`, `weight_kg` |
| `rewards` | `id`, `brand`, `title`, `subtitle`, `category` (transporte/comida/cine), `points_cost` (int), `original_price`, `promo_price`, `redemption_type` (QR_TICKET/COUPON_CODE), `image_url`, `logo_url`, `terms`, `locations` (jsonb), `is_active` (bool) |
| `redemptions` | `id`, `user_id` (FK), `reward_id` (FK), `unique_uuid` (uuid v4), `coupon_code` (varchar 10, unique, nullable), `qr_payload` (text, nullable), `qr_signature` (varchar 64), `status` (ACTIVE/USED/EXPIRED), `points_spent`, `used_at`, `expires_at`, timestamps |
| `point_transactions` | `id`, `user_id` (FK), `type` (EARN_DELIVERY/EARN_RAIN_BONUS/SPEND_REDEMPTION), `amount` (int +/-), `balance_after`, `reference_type`, `reference_id`, timestamps |

## 8. Catálogo oficial de recompensas (seed)

| Marca | Título | Categoría | Costo (PUNTOS) | Tipo | Detalle |
| --- | --- | ---: | ---: | --- | --- |
| Metro de Quito | 1 Viaje en el Metro de Quito | transporte | 80 | `QR_TICKET` | Pase QR válido en las 15 estaciones (Quitumbe a El Labrador). |
| Kobe Sushi & Rolls | Descuento en Combo 50 Bocados Sushi | comida | 150 | `COUPON_CODE` | 50% OFF: antes $24.00, paga $12.00. Válido en KOBE Quito. |
| KFC Ecuador | Combo KFC (2 Presas + Papas + Sundae + Pepsi) | comida | 300 | `COUPON_CODE` | Cupón canjeable en locales KFC Quito participantes. |
| Multicines | Entrada 2D + Canguil Mediano | cine | 220 | `COUPON_CODE` | Válido lunes a jueves en Multicines Quito (CCI, Recreo, Condado, Scala). |

## 9. Cobertura geográfica (seed: 18 puntos verdes)

| # | Nombre | Zona | Lat | Lng | Referencia |
| ---: | --- | --- | ---: | ---: | --- |
| 1 | Estación El Labrador | NORTE | -0.158920 | -78.485610 | Intermodal Metro / Parque Bicentenario Sur |
| 2 | Parque Bicentenario | NORTE | -0.145850 | -78.487940 | Acceso Av. Amazonas y antiguo terminal aéreo |
| 3 | Parque La Carolina | NORTE | -0.182460 | -78.484520 | Bulevar Naciones Unidas y Av. Shyris |
| 4 | Parque Central de Calderón | NORTE | -0.097840 | -78.423150 | Plaza central Calderón / Carapungo |
| 5 | Universidad Central del Ecuador | CENTRO | -0.199520 | -78.503840 | Entrada Av. América y Plaza Indoamérica |
| 6 | Sector La Loma Grande | CENTRO | -0.223810 | -78.507420 | Calle Rocafuerte / Mirador Mama Cuchara |
| 7 | Bulevar 24 de Mayo | CENTRO | -0.224950 | -78.515680 | Paseo peatonal y quebrada de Jerusalén |
| 8 | Plaza de San Francisco | CENTRO | -0.220480 | -78.515230 | Centro Histórico / Acceso estación Metro |
| 9 | Punto Verde Yavirac | CENTRO | -0.231450 | -78.518920 | Sector Yavirac / Ladera El Panecillo |
| 10 | Punto Verde San Roque | CENTRO | -0.224120 | -78.521640 | Av. Mariscal Sucre y mercado San Roque |
| 11 | Estación El Recreo | SUR | -0.253680 | -78.521890 | Intercambiador Metro / Trolebús Sur |
| 12 | Terminal Quitumbe | SUR | -0.291840 | -78.553920 | Estación Multimodal Sur / Plataforma |
| 13 | Parque Lineal Solanda | SUR | -0.266450 | -78.538710 | Av. Ajaví y Calle J (prevención desbordes) |
| 14 | Estación Cardenal de la Torre | SUR | -0.273120 | -78.530480 | Av. Cardenal de la Torre y Solanda |
| 15 | Parque Central de Cumbayá | VALLES | -0.203640 | -78.434210 | Plaza central Cumbayá / Zona comercial |
| 16 | Parque Central de Tumbaco | VALLES | -0.210890 | -78.401750 | Av. Interoceánica y parque central Tumbaco |
| 17 | San Rafael Triángulo de Piedra | VALLES | -0.305940 | -78.452680 | Redondel El Triángulo / Valle de los Chillos |
| 18 | Parque Central de Sangolquí | VALLES | -0.334180 | -78.447520 | Parque Turismo / Centro cantón Rumiñahui |

## 10. API REST (prefijo `/api/v1`)

### 10.1 Auth
- `POST /auth/register` (público): registra usuario, retorna Bearer token + perfil básico.
- `POST /auth/login` (público, rate limit): autentica y retorna token.
- `POST /auth/logout` (Bearer): invalida sesión/token actual.
- `GET /user/profile` (Bearer): perfil + saldo + métricas + cupones activos + nivel.
- `PUT /user/profile` (Bearer): actualiza nombre, sector o contraseña.

### 10.2 Dashboard
- `GET /dashboard/summary` (Bearer): saldo PUNTOS, kg recuperados, envases desviados, meta siguiente recompensa, recompensas rápidas, últimas entregas.
- `GET /dashboard/pluvial-status` (Bearer): clima del sector, `rain_bonus_active`, multiplicador 1.10x, mensaje preventivo.

### 10.3 Reciclaje
- `GET /recycling/stations` (Bearer): 18 puntos verdes; filtros `lat,lng,zone`; distancia por Haversine.
- `GET /recycling/stations/:id` (Bearer): detalle de estación.
- `POST /recycling/deliveries` (Bearer): valida `qr_session_token`, registra entrega/ítems, calcula peso/envases/puntos, transaccional.
- `GET /recycling/deliveries` (Bearer): historial paginado; filtro `material`.

### 10.4 Recompensas y canjes
- `GET /rewards` (Bearer): catálogo activo; filtro `category`; incluye `user_active_count` y `can_afford`.
- `GET /rewards/:id` (Bearer): detalle + locales + cupones activos del usuario para esa recompensa.
- `POST /redemptions` (Bearer): canjea recompensa (descuenta puntos, crea redemption irrepetible).
- `GET /redemptions` (Bearer): lista de cupones/QR; filtros `status`, `reward_id`.
- `GET /redemptions/:id` (Bearer): detalle de cupón/QR.
- `PATCH /redemptions/:id/mark-used` (Bearer/validador): marca `USED`; si ya usado responde 409.

### 10.5 Contrato de respuesta (según `Backend_Especificaciones.md`)
- Éxito: `{ "success": true, "data": { ... } }`, claves en `snake_case` (`points_balance`, `access_token`, `token_type: "Bearer"`...). Respuestas 204 sin cuerpo.
- Error: `{ "success": false, "statusCode", "error", "message", "path", "timestamp" }`.
- Registro exige `password_confirmation`; login con throttle 10/min; logout sin cuerpo revoca todas las sesiones (con `refresh_token` revoca solo esa).

## 11. Requisitos no funcionales

- **Seguridad:** hash de contraseña (argon2/bcrypt), Bearer auth, rate limit en login, CORS configurado para Expo, secretos en `.env`.
- **Validación:** DTOs validados (Zod/Standard Schema) con rechazo 422 y formato uniforme.
- **Errores:** filtro global de excepciones; respuestas JSON consistentes (401/404/409/422/500).
- **Concurrencia:** transacciones + `FOR UPDATE` en canjes.
- **Integridad:** FKs, uniques (`email`, `coupon_code`, `unique_uuid`), índices para consultas frecuentes.
- **Rendimiento:** Fastify adapter, consultas paginadas, cálculo de distancia en SQL.
- **Observabilidad:** preparado para integrar NestJS Observe (según AGENTS.md) cuando se requiera.
- **Plataforma:** ESM (`.js` en imports relativos), scripts/tests con Vitest.

## 12. Criterios de aceptación (alto nivel)

- Un usuario puede registrarse, iniciar/cerrar sesión y ver su perfil.
- Un usuario puede ver las 18 estaciones y el detalle de cada una.
- Una entrega válida acredita PUNTOS y registra impacto pluvial.
- Un usuario con saldo suficiente puede canjear la misma recompensa múltiples veces y recibe códigos/QR distintos.
- Un cupón/QR usado no puede reutilizarse (409).
- Los endpoints responden bajo `/api/v1` con formato de error uniforme.
