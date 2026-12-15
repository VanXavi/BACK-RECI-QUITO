import { readFileSync } from 'node:fs';
import { timingSafeEqual } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { apiReference } from '@scalar/nestjs-api-reference';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Env } from '../config/env.js';

const DOCS_PATH = '/docs';

function safeEqual(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  return ba.length === bb.length && timingSafeEqual(ba, bb);
}

function hasValidBasicAuth(header: string | undefined, user: string, pass: string): boolean {
  if (!header?.startsWith('Basic ')) return false;
  const decoded = Buffer.from(header.slice(6), 'base64').toString('utf8');
  const idx = decoded.indexOf(':');
  if (idx < 0) return false;
  // Evaluate both comparisons so timing doesn't reveal which one failed.
  const userOk = safeEqual(decoded.slice(0, idx), user);
  const passOk = safeEqual(decoded.slice(idx + 1), pass);
  return userOk && passOk;
}

/**
 * Serves the OpenAPI JSON at `/docs/openapi.json` and the Scalar reference at `/docs`.
 * Public when `DOCS_PUBLIC=true`; otherwise protected by HTTP Basic auth
 * (`DOCS_USER` / `DOCS_PASSWORD`).
 */
function appVersion(): string {
  try {
    const pkg = JSON.parse(readFileSync(new URL('../../../package.json', import.meta.url), 'utf8')) as { version?: string };
    return pkg.version ?? '0.0.0';
  } catch {
    return '0.0.0';
  }
}

const brandCss = `
.light-mode, .dark-mode { --scalar-color-accent: #16a34a; --scalar-background-accent: #dcfce71f; }
.light-mode { --scalar-button-1: #16a34a; --scalar-button-1-hover: #15803d; --scalar-button-1-color: #fff; }
.dark-mode { --scalar-button-1: #22c55e; --scalar-button-1-hover: #16a34a; --scalar-button-1-color: #052e16; }
`;

function description(appName: string): string {
  return `
API REST de **${appName}**, la plataforma de reciclaje del Distrito Metropolitano de Quito: los ciudadanos entregan envases en **18 Puntos Verdes**, ganan **PUNTOS** y los canjean por recompensas con QR y cupones irrepetibles.

## Autenticación: Bearer JWT + refresh token

| Token | Formato | Duración | Uso |
| --- | --- | --- | --- |
| \`access_token\` | JWT (HS256) | **15 minutos** | Cabecera \`Authorization: Bearer <access_token>\` en cada petición protegida |
| \`refresh_token\` | Opaco, **un solo uso** | 30 días (máx. 90 por sesión) | \`POST /auth/refresh\` para obtener un par nuevo |

**Flujo recomendado en la app (Expo):**
1. \`POST /auth/register\` o \`POST /auth/login\` → guardar ambos tokens en \`expo-secure-store\`.
2. Llamar a la API con el access token. Si responde **401**, llamar a \`POST /auth/refresh\` y reintentar una vez.
3. Si el refresh también falla (401), volver a la pantalla de login.
4. \`POST /auth/logout\` al cerrar sesión y borrar los tokens del dispositivo.

Para probar aquí: ejecuta **Iniciar sesión**, copia el \`access_token\` y pégalo en **Authentication → Bearer Token**. Las rutas con candado lo exigen; todas las demás son públicas.

## Convenciones

- Prefijo \`/api/v1\`; JSON con claves en **snake_case**; la moneda se llama siempre **PUNTOS**.
- **Éxito:** \`{ "success": true, "data": ... }\`. Las respuestas 204 no llevan cuerpo.
- **Error:** \`{ "success": false, "statusCode", "error", "message", "path", "timestamp" }\`, donde \`message\` puede ser un arreglo en validaciones.

| Código | Significado |
| --- | --- |
| 401 | Token ausente, inválido o expirado |
| 403 | Autenticado pero la acción no está permitida (p. ej. contraseña actual incorrecta) |
| 404 | Recurso inexistente |
| 409 | Conflicto (correo duplicado, QR/cupón ya usado) |
| 422 | Validación fallida |
| 429 | Demasiadas peticiones (límite por IP) |
`.trim();
}

/**
 * Serves the OpenAPI JSON at `/docs/openapi.json` and the Scalar reference at `/docs`.
 * Public when `DOCS_PUBLIC=true`; otherwise protected by HTTP Basic auth
 * (`DOCS_USER` / `DOCS_PASSWORD`).
 */
export function setupDocs(app: INestApplication, env: Env): void {
  const config = new DocumentBuilder()
    .setTitle(`${env.APP_NAME} API`)
    .setDescription(description(env.APP_NAME))
    .setVersion(appVersion())
    .setContact(`${env.APP_NAME} · Backend`, '', '')
    .addServer('/', 'Servidor actual')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Access token JWT (15 min) obtenido en `/auth/login` o `/auth/register`. Formato: `Authorization: Bearer <access_token>`.',
      },
      'bearer',
    )
    .addTag('Autenticación', 'Registro, inicio y cierre de sesión, y renovación de tokens.')
    .addTag('Perfil', 'Datos del ciudadano autenticado: saldo de PUNTOS, impacto, nivel y cupones activos.')
    .addTag('Reciclaje', 'Mapa de los 18 Puntos Verdes y registro e historial de entregas que acreditan PUNTOS.')
    .addTag('Recompensas', 'Catálogo de recompensas con saldo y cupones activos del usuario.')
    .addTag('Canjes', 'Canje de PUNTOS por QR y cupones irrepetibles, y su validación de uso.')
    .addTag('Inicio', 'Pantalla Inicio: resumen del usuario y estado pluvial con bono por lluvia.')
    .addTag('Administración', 'Rutas del panel de administración. Exigen una cuenta con is_admin (ver ADMIN_EMAILS).')
    .addTag('Salud', 'Sondas para el orquestador: /health (liveness) y /ready (readiness con base de datos).')
    .build();
  const document = SwaggerModule.createDocument(app, config);

  const fastify = app.getHttpAdapter().getInstance() as FastifyInstance;

  if (!env.DOCS_PUBLIC) {
    const user = env.DOCS_USER!;
    const pass = env.DOCS_PASSWORD!;
    fastify.addHook('onRequest', async (req: FastifyRequest, reply: FastifyReply) => {
      const path = req.url.split('?')[0]!;
      if (path !== DOCS_PATH && !path.startsWith(`${DOCS_PATH}/`)) return;
      if (!hasValidBasicAuth(req.headers.authorization, user, pass)) {
        return reply
          .status(401)
          .header('WWW-Authenticate', 'Basic realm="RECI-QUITO docs", charset="UTF-8"')
          .send({ statusCode: 401, error: 'Unauthorized', message: 'Documentation requires credentials' });
      }
    });
  }

  fastify.get(`${DOCS_PATH}/openapi.json`, async (_req, reply) => reply.send(document));
  const reference = apiReference({
    url: `${DOCS_PATH}/openapi.json`,
    pageTitle: `${env.APP_NAME} · API`,
    metaData: { title: `${env.APP_NAME} · API`, description: `Documentación de la API de ${env.APP_NAME}` },
    theme: 'default',
    customCss: brandCss,
    persistAuth: true,
    defaultOpenFirstTag: true,
    hideClientButton: true,
    authentication: { preferredSecurityScheme: 'bearer' },
  } as never) as unknown as (
    req: FastifyRequest,
    reply: FastifyReply,
  ) => void;

  fastify.get(DOCS_PATH, (req, reply) => {
    // Helmet's default CSP blocks Scalar's CDN script and inline bootstrap; relax it for this page only.
    void reply.header(
      'content-security-policy',
      "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; " +
        "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://fonts.googleapis.com; " +
        "font-src 'self' data: https://fonts.gstatic.com https://cdn.jsdelivr.net; " +
        "img-src 'self' data: https:; connect-src 'self' https:; worker-src 'self' blob:",
    );
    reference(req, reply);
  });
}
