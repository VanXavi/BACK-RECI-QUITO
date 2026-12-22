# RECI-QUITO Backend

API REST de RECI-QUITO (Quito, Ecuador) para la app móvil React Native / Expo: ciudadanos reciclan en 18 puntos verdes, ganan PUNTOS y los canjean por recompensas con QR/cupones irrepetibles.
Contrato funcional: Backend_Especificaciones.md. Terminología oficial: PUNTOS.

## Stack
NestJS 12 · Fastify · TypeScript ESM · PostgreSQL + Drizzle · @nestjs/authentication (JWT + refresh) · Zod · OpenAPI + Scalar · SWC · Vitest · Bun

## Módulos
- auth: Registro, login, refresh, logout
- user: Perfil, métricas y nivel
- common: Formato de respuestas y errores
- config: Variables de entorno
- database: Esquema, migraciones, seed
- docs: Scalar + OpenAPI
- logging: Logger de Nest, request id, log de acceso
- cache: Caché en memoria de catálogo y estaciones
- recycling: Puntos verdes y entregas
- rewards: Catálogo de recompensas
- redemptions: Canjes, QR/cupones, validación de uso
- dashboard: Resumen de Inicio y estado pluvial
- weather: Clima por sector y regla del bono por lluvia
- health: Sondas /health y /ready
- admin: Roles y API del panel (is_admin, administradores desde .env, AdminGuard, configuración, catálogo y consultas)
- settings: Configuración editable (tarifas de PUNTOS, bono de lluvia, caducidad y reglas sector → zona)
- admin/: Panel React (Vite + shadcn + TanStack Query), servido en /admin
- maintenance: Tareas periódicas en el proceso (caducidad de canjes, limpieza)

Avance detallado en ROADMAP.md y STATUS.md.

## Estructura
src/
  main.ts                 # bootstrap Fastify, CORS, helmet, docs
  app.module.ts
  modules/                # NEGOCIO: un módulo por dominio (cada uno con README.md)
    auth/                 # controllers, services, repositories, providers, stores, schemas, auth.module.ts
    user/                 # controllers, services, schemas, utils, user.module.ts
    recycling/            # estaciones y entregas (ver su README)
  core/                   # CONFIGURACIÓN GENERAL y piezas transversales
    config/               # validación de env (Zod)
    database/             # módulo Drizzle, esquema, migraciones, seed
    common/               # filtro de errores, interceptor de respuesta
    docs/                 # OpenAPI + Scalar
test/
  e2e/                    # app completa sobre PostgreSQL en memoria (*.e2e-spec.ts)
  integration/            # repositorios/servicios contra SQL real (*.int-spec.ts)
  helpers/                # createTestApp, createTestDb, setup de env

Las pruebas unitarias viven junto al código (*.spec.ts).

## Requisitos Previos
- Bun instalado en el sistema (entorno de ejecución y gestor de paquetes).
- PostgreSQL instalado y en ejecución (local o en la nube, con una base de datos creada para el proyecto).


******************************************INSTALACION PASOS(OBLIGATORIO)*********************************************************

## Instalación y Puesta en Marcha (Paso a Paso)
Ejecuta estos comandos dentro de la carpeta raíz del repositorio backend (BACK-RECI-QUITO):

1. Instalar dependencias:
bun install

2. Configurar variables de entorno:
cp .env.example .env
Ajusta en tu .env:
- DATABASE_URL: cadena de conexión a tu base de datos PostgreSQL.
- AUTH_SECRET: clave secreta para JWT (mínimo 32 caracteres).
- DOCS_PUBLIC, DOCS_USER, DOCS_PASSWORD: acceso a la documentación OpenAPI/Scalar.

3. Ejecutar migraciones y cargar datos iniciales (Seed):
bun run db:migrate
bun run db:seed
(db:migrate crea las tablas del esquema en PostgreSQL y db:seed carga los 18 Puntos Verdes oficiales de Quito en Norte, Centro, Sur y Valles. Si modificas el esquema en desarrollo, corre bun run db:generate antes de db:migrate.)

4. Levantar el servidor:
bun run start:dev
El servidor quedará disponible en http://localhost:3000/api/v1.

Para producción:
bun run build
bun run start:prod

5. Verificar que funciona correctamente:
- Documentación interactiva (Scalar + OpenAPI): http://localhost:3000/docs (libre con DOCS_PUBLIC=true; si no, usa DOCS_USER/DOCS_PASSWORD).
- Sondas de estado: http://localhost:3000/health y http://localhost:3000/ready.
- Panel administrativo: http://localhost:3000/admin.
- Conexión con el Frontend: apunta la URL de la API al servidor activo y cambia DEV_BYPASS_AUTH = false en el frontend al conectar el entorno real.

## Scripts
- start:dev / start:prod: Desarrollo con watch / producción (bun run build antes)
- build: Compila con SWC + type-check
- test / test:integration / test:e2e: Unitarias / integración / e2e
- test:all / test:cov: Las tres suites / cobertura unitaria
- lint: oxlint
- db:generate / db:migrate / db:seed: Migraciones y datos iniciales

## Convenciones de la API
- Prefijo /api/v1; éxito { "success": true, "data": ... }, error { "success": false, "statusCode", "error", "message", ... }.
- Claves de entrada y salida en snake_case.
- Rutas protegidas por defecto (Bearer); públicas con @Public().

Reglas completas para quien desarrolle (o un agente): AGENTS.md. Producto: PRD.md.

## Reglas clave del dominio
- Un usuario puede canjear la misma recompensa varias veces; cada canje es una fila independiente.
- QR Metro: RQ-METRO|{redemption_id}|{unique_uuid}|{hmac_12_chars}; cupón: 10 caracteres (8 letras sin 0,1,O,I + 2 números), único en BD.
- Canje transaccional con SELECT ... FOR UPDATE; un QR/cupón usado responde 409.
