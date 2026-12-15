import { existsSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import { Logger } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import fastifyStatic from '@fastify/static';
import type { FastifyInstance } from 'fastify';

export const ADMIN_UI_PREFIX = '/admin';

/**
 * Sirve el panel (build de `admin/`) en `/admin`. Los assets de Vite llevan hash en el nombre → caché larga e inmutable;
 * `index.html` nunca se cachea para que un despliegue nuevo se vea al recargar. Cualquier ruta del router del panel
 * (`/admin/zonas`) devuelve `index.html`; una ruta con extensión que no existe (`/admin/assets/x.js`) es un 404 real.
 *
 * Si el directorio no existe (no se compiló el panel) no se registra nada y la API sigue igual. Devuelve si se registró.
 * Registrar **después** de helmet/compress para que sus cabeceras también se apliquen aquí.
 */
export async function registerAdminUi(app: NestFastifyApplication, dir: string): Promise<boolean> {
  const root = resolve(dir);
  const logger = new Logger('AdminUi');
  if (!existsSync(resolve(root, 'index.html'))) {
    logger.warn(`Admin panel not served: ${root}/index.html not found (run "bun run admin:build")`);
    return false;
  }
  const instance = app.getHttpAdapter().getInstance() as unknown as FastifyInstance;
  await instance.register(
    async (scope) => {
      await scope.register(fastifyStatic, {
        root,
        prefix: '/',
        wildcard: false,
        index: false,
        redirect: false,
        setHeaders: (res, path) => {
          const cache = path.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache';
          res.header('Cache-Control', cache);
        },
      });
      const spa = (_req: unknown, reply: { header: (k: string, v: string) => typeof reply; sendFile: (f: string) => unknown }) =>
        reply.header('Cache-Control', 'no-cache').sendFile('index.html');
      scope.get('/', spa as never);
      scope.setNotFoundHandler((req, reply) => {
        const path = req.url.split('?')[0]!;
        if ((req.method === 'GET' || req.method === 'HEAD') && extname(path) === '') return spa(req, reply as never);
        return reply.code(404).send({
          success: false, statusCode: 404, error: 'Not Found', message: `Cannot ${req.method} ${path}`, path, timestamp: new Date().toISOString(),
        });
      });
    },
    { prefix: ADMIN_UI_PREFIX },
  );
  logger.log(`Admin panel served at ${ADMIN_UI_PREFIX}/ from ${root}`);
  return true;
}
