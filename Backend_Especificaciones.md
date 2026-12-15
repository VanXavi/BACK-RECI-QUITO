**MANUAL INTEGRAL DE ARQUITECTURA Y BACKEND · V2.0** 

# **RECI-QUITO — Guía Maestra para Desarrollo Backend** 

Especificación técnica completa en Laravel (Sanctum) para Frontend React Native / Expo (TypeScript) 

|**STACK BACKEND**|**STACK FRONTEND**|**SISTEMA DE PUNTOS**|**COBERTURA GEOGRÁFICA**|
|---|---|---|---|
|Laravel 11+ · PHP 8.2+ ·|React Native · Expo SDK ·|Moneda oficial:**PUNTOS**|18 Puntos Verdes (Norte,|
|MySQL/PostgreSQL · Laravel|TypeScript(<br>`expo-secure-`|(antes Eco-Puntos)|Centro, Sur y Valles de Quito)|
|Sanctum|`store` )|||



## **<mark>1. Visión del Sistema y Reglas de Negocio Consolidadas</mark>** 

El backend de **RECI-QUITO** gestiona toda la lógica transaccional, validación criptográfica de códigos QR irrepetibles, inventario de cupones múltiples por usuario, geolocalización de estaciones inteligentes en el Distrito Metropolitano de Quito (DMQ) y cálculo de impacto ambiental para prevención de taponamientos pluviales. 

#### **Decisiones de Diseño e Identidad Sincronizadas con el Frontend:** 

- **Terminología oficial:** Toda la API debe usar exclusivamente el término **PUNTOS** <mark>(</mark> <mark>`points` ,</mark> <mark>`points_balance` ,</mark> <mark>`points_cost`</mark> ). Se elimina por completo el término _"ECO-PUNTOS"_ . 

- **Paleta y Assets Oficiales:** Verde esmeralda <mark>(</mark> <mark>`#16A34A` )</mark> , Naranja vibrante <mark>(</mark> <mark>`#F97316` )</mark> y Verde menta claro <mark>(</mark> <mark>`#DCFCE7` )</mark> . Las recompensas tienen imágenes limpias con fondo blanco ( <mark>`#FFFFFF` )</mark> y logos actualizados (Metro de Quito, Kobe Sushi & Rolls, KFC Ecuador, Multicines). 

- **Cálculo de Prevención Pluvial:** Cada entrega convierte el peso reciclado en envases desviados de alcantarillas y quebradas usando factores reales: **25 g** por botella PET <mark>(</mark> <mark>`weight_kg / 0.025` )</mark> , **14 g** por lata de aluminio <mark>(</mark> <mark>`weight_kg / 0.014` )</mark> y factor equivalente para cartón compacto. 

## **<mark>2. Arquitectura de Base de Datos (Migraciones Laravel)</mark>** 

El desarrollador backend debe implementar las siguientes tablas principales garantizando integridad referencial, índices únicos e historial inmutable de movimientos: 



<!-- Start of picture text -->
Reglas / Índices<br>total_kg_recovered (decimal email<br>solo dentro de<br>con bloqueo<br>(decimal 10,7), status<br>( latitude ,<br>, qr_session_token<br><!-- End of picture text -->

|**Tabla**|**Campos Clave y Tipos**|
|---|---|
|`users`|`id` ,<br>`name` ,<br>`email` ,<br>`password` ,<br>`sector` (ej. "Sector Yavirac · Quito"),<br>`points_balance` (int, default 0),<br>`total_kg`<br>8,2),<br>`total_containers_diverted` (int),<br>`avatar_url`|
|`recycling_stations`|`id` ,<br>`code` ,<br>`name` ,<br>`zone` (NORTE, CENTRO, SUR, VALLES),<br>`address` ,<br>`latitude` (decimal 10,7),<br>`longitude` (d<br>(ONLINE, MAINTENANCE, FULL),<br>`fill_percentage` (tinyint),<br>`accepted_materials` (JSON),<br>`schedule`|
|`deliveries`y<br>`delivery_items`|`id` ,<br>`user_id` ,<br>`station_id` ,<br>`qr_session_token` ,<br>`total_weight_kg` ,<br>`containers_diverted` ,<br>`points_ea`<br>`rain_bonus_applied` (bool)<br>Items:<br>`material` (PET, ALUMINUM, CARDBOARD),<br>`units` ,<br>`weight_kg`|
|`rewards`|`id` ,<br>`brand` ,<br>`title` ,<br>`subtitle` ,<br>`category` (transporte, comida, cine),<br>`points_cost` (int),<br>`original_price` ,<br>`p`<br>`redemption_type` (QR_TICKET, COUPON_CODE),<br>`image_url` ,<br>`logo_url` ,<br>`terms` ,<br>`is_active`|
|`redemptions`|`id` ,<br>`user_id` ,<br>`reward_id` ,<br>`unique_uuid` (UUIDv4),<br>`coupon_code` (varchar 10, nullable),<br>`qr_payload` (text, nu<br>(varchar 64),<br>`status` (ACTIVE, USED, EXPIRED),<br>`points_spent` ,<br>`used_at` ,<br>`expires_at`|
|`point_transactions`|`id` ,<br>`user_id` ,<br>`type` (EARN_DELIVERY, EARN_RAIN_BONUS, SPEND_REDEMPTION),<br>`amount` (int +/-),<br>`balance`<br>`reference_type` ,<br>`reference_id`|





<!-- Start of picture text -->
promo_price ,<br>canjes previos.<br>(text, nullable), qr_signature unique_uuid<br>coupon_code<br>( user_id ,<br>status )<br>balance_after ,<br><!-- End of picture text -->

RECI-QUITO · Especificación Backend Laravel + Expo (TypeScript) 

Guía Completa de Desarrollo v2.0 | Página 1 de 6 

## **<mark>3. Lógica Crítica: Códigos QR Irrepetibles y Múltiples Canjes</mark>** 

**Requisito Crítico de Negocio:** Un usuario puede canjear la **misma recompensa varias veces** (por ejemplo, tener 2 o 3 cupones activos de KFC o 3 boletos QR activos del Metro de Quito al mismo tiempo) sin que se sobrescriban ni colisionen. Cada canje es una fila independiente en <mark>`redemptions`</mark> con su propio identificador criptográfico irrepetible. 

### **3.1. Generación de Códigos Irrepetibles (100% Sin Colisiones)** 

#### **1. Para Boletos con QR (ej. Metro de Quito):** 

- 

- Cada canje genera un <mark>`Str::uuid()->toString()`</mark> único en base de datos más una firma HMAC-SHA256 con la <mark>`APP_KEY`</mark> de Laravel para evitar falsificaciones. 

- El campo <mark>`qr_payload`</mark> que lee la app Expo tiene el formato: <mark>`RQ-METRO|{redemption_id}|{unique_uuid}| {hmac_12_chars}`</mark> . 

- Al escanearse en el torniquete o validador, el endpoint verifica que <mark>`status === 'ACTIVE'` ,</mark> cambia el estado a <mark>`USED`</mark> y bloquea cualquier reuso posterior (retorna HTTP <mark>`409 Conflict`</mark> si intentan escanearlo otra vez). 

#### **2. Para Cupones Alfanuméricos (KFC, Kobe Sushi, Multicines):** 

- 

- Genera un código único de **10 caracteres exactos** : **8 letras mayúsculas** (excluyendo caracteres confusos como <mark>`O` ,</mark> <mark>`I` ,</mark> <mark>`0` ,</mark> <mark>`1` )</mark> + **2 números** (ej. <mark>`KOBEQT84MX` )</mark> , verificado con un bucle <mark>`while (Redemption::where('coupon_code',`</mark> 

- <mark>`$code)->exists())`</mark> y respaldado por restricción <mark>`UNIQUE`</mark> en MySQL/PostgreSQL. 

**3. Control de Concurrencia al Canjear (** **<mark>`lockForUpdate` )</mark> :** 

- 

- Si el usuario pulsa rápido dos veces "Canjear", Laravel bloquea el registro del usuario con 

- <mark>`User::where('id', $user->id)->lockForUpdate()->first()`</mark> dentro de <mark>`DB::transaction()` .</mark> Así se garantiza 

- que nunca se gasten puntos que no existen y que cada petición genere un código distinto. 

## **<mark>4. Catálogo Of</mark> i** **<mark>cial de Recompensas (Seeder Obligatorio)</mark>** 

El seeder <mark>`RewardSeeder.php`</mark> debe cargar exactamente las siguientes recompensas sincronizadas con las tarjetas y activos gráficos diseñados en el frontend: 

|**Marca / Aliado**|**Título de la Recompensa**|**Categoría**|**Costo**|**Tipo Canje**|**Detalle Comercial**|
|---|---|---|---|---|---|
|**Metro de Quito**|1 Viaje en el Metro de Quito|`transporte`|**80 PUNTOS**|`QR_TICKET`|Pase QR válido en<br>las 15 estaciones<br>(Quitumbe a El<br>Labrador).|
|**Kobe Sushi & Rolls**|Descuento en Combo 50 Bocados<br>Sushi|`comida`|**150 PUNTOS**|`COUPON_CODE`|50% OFF: Antes<br>$24.00 → Paga<br>solo**$12.00**. Válido<br>en KOBE Quito.|
|**KFC Ecuador**|Combo KFC (2 Presas + Papas +<br>Sundae + Pepsi)|`comida`|**300 PUNTOS**|`COUPON_CODE`|Cupón canjeable<br>en locales KFC<br>Quito participantes.|
|**Multicines**|Entrada 2D + Canguil Mediano|`cine`|**220 PUNTOS**|`COUPON_CODE`|Válido de lunes a<br>jueves en salas<br>Multicines Quito<br>(CCI, Recreo,<br>Condado, Scala).|



## **<mark>5. Cobertura Geográf</mark> i** **<mark>ca Completa: 18 Puntos Verdes en Quito</mark>** 

Para el módulo de **Mapas** ( <mark>`react-native-maps`</mark> en Expo), el backend debe incluir un <mark>`StationSeeder.php`</mark> con los **18 puntos estratégicos** solicitados que cubren Norte, Centro, Sur y Valles de Quito, listos para consultar por proximidad o zona: 

RECI-QUITO · Especificación Backend Laravel + Expo (TypeScript) 

Guía Completa de Desarrollo v2.0 | Página 2 de 6 

|**#**<br>1|**Nombre del Punto Verde**<br>**Estación El Labrador**|**Zona**<br>**NORTE**|**Coordenadas (Lat, Lng)**<br>`-0.158920, -78.485610`|**Referencia / Cobertura Pluvial**<br>Intermodal Metro / Parque<br>Bicentenario Sur|
|---|---|---|---|---|
|2|**Parque Bicentenario**|**NORTE**|`-0.145850, -78.487940`|Acceso Av. Amazonas y antiguo<br>terminal aéreo|
|3|**Parque La Carolina**|**NORTE**|`-0.182460, -78.484520`|Bulevar Naciones Unidas y Av.<br>Shyris|
|4|**Parque Central de Calderón**|**NORTE**|`-0.097840, -78.423150`|Plaza central Calderón / Carapungo|
|5|**Universidad Central del Ecuador**|**CENTRO**|`-0.199520, -78.503840`|Entrada Av. América y Plaza<br>Indoamérica|
|6|**Sector La Loma Grande**|**CENTRO**|`-0.223810, -78.507420`|Calle Rocafuerte / Mirador Mama<br>Cuchara|
|7|**Bulevar 24 de Mayo**|**CENTRO**|`-0.224950, -78.515680`|Paseo peatonal y quebrada de<br>Jerusalén|
|8|**Plaza de San Francisco**|**CENTRO**|`-0.220480, -78.515230`|Centro Histórico / Acceso estación<br>Metro|
|9|**Punto Verde Yavirac**|**CENTRO**|`-0.231450, -78.518920`|Sector Yavirac / Ladera El Panecillo|
|10|**Punto Verde San Roque**|**CENTRO**|`-0.224120, -78.521640`|Av. Mariscal Sucre y mercado San<br>Roque|
|11|**Estación El Recreo**|**SUR**|`-0.253680, -78.521890`|Intercambiador Metro / Trolebús Sur|
|12|**Terminal Quitumbe**|**SUR**|`-0.291840, -78.553920`|Estación Multimodal Sur / Plataforma|
|13|**Parque Lineal Solanda**|**SUR**|`-0.266450, -78.538710`|Av. Ajaví y Calle J (prevención<br>desbordes)|
|14|**Estación Cardenal de la Torre**|**SUR**|`-0.273120, -78.530480`|Av. Cardenal de la Torre y Solanda|
|15|**Parque Central de Cumbayá**|**VALLES**|`-0.203640, -78.434210`|Plaza central Cumbayá / Zona<br>comercial|
|16|**Parque Central de Tumbaco**|**VALLES**|`-0.210890, -78.401750`|Av. Interoceánica y parque central<br>Tumbaco|
|17|**San Rafael · Triángulo de Piedra**|**VALLES**|`-0.305940, -78.452680`|Redondel El Triángulo / Valle de los<br>Chillos|
|18|**Parque Central de Sangolquí**|**VALLES**|`-0.334180, -78.447520`|Parque Turismo / Centro cantón<br>Rumiñahui|



RECI-QUITO · Especificación Backend Laravel + Expo (TypeScript) 

Guía Completa de Desarrollo v2.0 | Página 3 de 6 

## **<mark>6. Especifcación Completa de Endpoints API REST (</mark> i** **<mark>`/api/v1` )</mark>** 

### **6.1. Autenticación y Perfil (Laravel Sanctum)** 

#### **`POST /api/v1/auth/register` Público** 



<!-- Start of picture text -->
Crea la cuenta del usuario, valida correo único y contraseña segura, y entrega el token Bearer inmediato para iniciar sesión sin<br>pasos extra.<br>// Request<br>{<br>  "name": "Iván",<br>  "email": "ivan@reciquito.ec",<br>  "password": "Password123!",<br>  "password_confirmation": "Password123!",<br>  "sector": "Sector Yavirac · Quito"<br>}<br>// Response 201 Created<br>{ "success": true, "data": { "access_token": "1|...", "token_type": "Bearer", "user": { "id": 1, "name":<br>"Iván", "points_balance": 0 } } }<br><!-- End of picture text -->



<!-- Start of picture text -->
POST /api/v1/auth/login Público<br>Valida credenciales (con throttle:10,1 anti fuerza bruta) y retorna el token Sanctum para almacenar en<br>expo-secure-store .<br>POST /api/v1/auth/logout Bearer Token<br>Elimina el token actual  ( $request->user()->currentAccessToken()->delete() )  al pulsar  "Cerrar Sesión" .<br>GET /api/v1/user/profile Bearer Token<br>Retorna perfil completo:  points_balance ,  total_kg_recovered ,  total_containers_diverted ,  conteo de cupones<br>activos y nivel ciudadano.<br>PUT /api/v1/user/profile Bearer Token<br>Actualiza nombre, sector residencial en Quito o contraseña actual.<br>6.2. Inicio (Dashboard Dinámico y Widget Pluvial)<br>GET /api/v1/dashboard/summary Bearer Token<br>Entrega todos los datos de la pantalla  Inicio : saldo en  PUNTOS , kilos recuperados, envases fuera de desagües, meta dinámica<br>hacia la siguiente recompensa, recompensas rápidas al alcance del saldo y últimas entregas.<br><!-- End of picture text -->

**`GET /api/v1/dashboard/pluvial-status` Bearer Token** Devuelve clima actual del sector del usuario en Quito ( <mark>`temperature_c` ,</mark> <mark>`weather_condition` )</mark> , si el bono por lluvia está activo <mark>(</mark> <mark>`rain_bonus_active: true`</mark> , multiplicador <mark>`1.10x` )</mark> y mensaje preventivo. 

RECI-QUITO · Especificación Backend Laravel + Expo (TypeScript) 

Guía Completa de Desarrollo v2.0 | Página 4 de 6 

### **6.3. Mapa de Puntos Verdes y Registro de Entregas** 

#### **`GET /api/v1/recycling/stations`** 

**Bearer Token** 

Retorna los **18 Puntos Verdes de Quito** con coordenadas, zona ( <mark>`NORTE` ,</mark> <mark>`CENTRO` ,</mark> <mark>`SUR` ,</mark> <mark>`VALLES` )</mark> , estado operativo y distancia en km si se envían <mark>`?lat=...&lng=...&zone=...` .</mark> 

#### **`GET /api/v1/recycling/stations/{id}`** 

**Bearer Token** 

Ficha completa de una estación específica al tocar su pin en el mapa de Expo. 

#### **`POST /api/v1/recycling/deliveries` Bearer Token** 

Valida el <mark>`qr_session_token`</mark> único de la máquina recicladora, calcula peso, envases evitados en alcantarillas y suma los **PUNTOS** ganados en <mark>`point_transactions` .</mark> 

#### **`GET /api/v1/recycling/deliveries`** 

**Bearer Token** 

Historial paginado de entregas del usuario (vista _"Ver puntos >"_ ) con filtro opcional <mark>`?material=PET|ALUMINUM|CARDBOARD` .</mark> 

### **6.4. Recompensas, Cupones Múltiples y Validación QR** 

#### **`GET /api/v1/rewards` Bearer Token** 

Lista el catálogo activo filtrado por <mark>`?category=all|transporte|comida|cine` .</mark> Incluye el campo calculado <mark>`user_active_count`</mark> (cantidad de cupones/QR con <mark>`status = ACTIVE`</mark> que posee el usuario para esa marca) y <mark>`can_afford`</mark> (booleano según su saldo actual). 

#### **`GET /api/v1/rewards/{id}`** 

**Bearer Token** 

Detalle completo de la promoción, locales válidos en Quito y lista de cupones activos del usuario para esa recompensa. 

#### **`POST /api/v1/redemptions`** 

**Bearer Token** 

Canjea una recompensa descontando <mark>`points_cost`</mark> y generando un registro nuevo e irrepetible en <mark>`redemptions`</mark> (permite reclamar la misma recompensa N veces mientras tenga saldo). 

```
// Request
{ "reward_id": 1 }
```

```
// Response 201 Created (Ejemplo Metro de Quito - QR Irrepetible)
{
  "success": true,
  "data": {
    "redemption_id": 215,
    "unique_uuid": "9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d",
    "reward_title": "1 Viaje en el Metro de Quito",
    "redemption_type": "QR_TICKET",
    "qr_payload": "RQ-METRO|215|9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d|8f94a1c2e7b0",
    "coupon_code": null,
    "status": "ACTIVE",
    "points_spent": 80,
    "new_points_balance": 160
  }
}
```

RECI-QUITO · Especificación Backend Laravel + Expo (TypeScript) 

Guía Completa de Desarrollo v2.0 | Página 5 de 6 

#### **`GET /api/v1/redemptions` Bearer Token** Lista los cupones y boletos QR del usuario. Permite filtrar por <mark>`?status=ACTIVE|USED`</mark> y <mark>`?reward_id=2`</mark> para navegar entre múltiples cupones activos dentro del modal. 

|**Bearer Token**<br>**`GET`**<br>**`/api/v1/redemptions/{id}`**|
|---|
|Obtiene un cupón o código QR específico para mostrarlo en pantalla completa o copiar el código de 10 caracteres al portapapeles.|
|**Bearer / Validador**<br>**`PATCH`**<br>**`/api/v1/redemptions/{id}/mark-used`**|
|Marca el cupón o QR como consumido (<br>`status = USED` ,<br>`used_at = now()` ). Si ya fue usado previamente, rechaza la<br>operación con HTTP<br>`409 Conflict` .|



## **<mark>7. Checklist Técnico para Puesta en Producción (Laravel + Expo)</mark>** 

1. **Configuración CORS en Laravel (** **<mark>`config/cors.php` )</mark> :** Habilitar rutas <mark>`api/*`</mark> y cabeceras <mark>`Authorization` ,</mark> <mark>`ContentType` ,</mark> <mark>`Accept`</mark> para peticiones móviles. 

2. **Formato de Errores Estandarizado** **<mark>(</mark>** **<mark>`bootstrap/app.php` )</mark> :** Capturar <mark>`ValidationException` (</mark> <mark>`422` )</mark> , <mark>`AuthenticationException` (</mark> <mark>`401` )</mark> y <mark>`ModelNotFoundException` (</mark> <mark>`404` )</mark> devolviendo siempre JSON limpio (nunca 

HTML). 

3. **Pruebas Locales con Expo Go:** Exponer el servidor Laravel mediante <mark>`php artisan serve --host=0.0.0.0`</mark> o túnel HTTPS <mark>(</mark> <mark>`ngrok http 8000`</mark> ) y configurar <mark>`EXPO_PUBLIC_API_URL`</mark> en el proyecto TypeScript. 

4. **Seeders Iniciales Obligatorios:** Ejecutar <mark>`php artisan migrate --seed`</mark> cargando los **18 Puntos Verdes de Quito** , las **4 Recompensas Oficiales** y un usuario de prueba ( <mark>`Iván · 240 PUNTOS` )</mark> . 

RECI-QUITO · Especificación Backend Laravel + Expo (TypeScript) 

Guía Completa de Desarrollo v2.0 | Página 6 de 6 

