import { NestFactory } from '@nestjs/core';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Logger, StandardSchemaValidationPipe } from '@nestjs/common';
import helmet from '@fastify/helmet';
import compress from '@fastify/compress';
import multipart from '@fastify/multipart';
import { AppModule } from './app.module.js';
import { HttpExceptionFilter } from './core/common/filters/http-exception.filter.js';
import { getEnv } from './core/config/env.js';
import { registerAdminUi } from './core/http/admin-ui.js';
import { setupDocs } from './core/docs/setup-docs.js';
import { createFastifyAdapter } from './core/http/fastify-adapter.js';
import { buildLogger } from './core/logging/logger.config.js';

async function bootstrap(): Promise<void> {
  const env = getEnv();

  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    createFastifyAdapter(),
    { logger: buildLogger(env), bufferLogs: true },
  );
  app.useLogger(buildLogger(env));
  app.flushLogs();

  const corsOrigin =
    env.CORS_ORIGIN === '*'
      ? true
      : env.CORS_ORIGIN.split(',')
          .map((origin) => origin.trim())
          .filter(Boolean);

  app.enableCors({
    origin: corsOrigin,
    credentials: true,
  });

  // SIGTERM/SIGINT → cierre ordenado: termina las peticiones en curso y cierra el pool de la BD.
  app.enableShutdownHooks();

  app.setGlobalPrefix('api/v1', { exclude: ['health', 'ready'] });
  app.useGlobalPipes(
    new StandardSchemaValidationPipe({
      errorHttpStatusCode: 422,
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());

  await app.register(helmet as never);
  await app.register(compress as never);
  await app.register(multipart as never, {
    limits: {
      fileSize: 5 * 1024 * 1024,
    },
  });

  if (env.ADMIN_UI_ENABLED) await registerAdminUi(app, env.ADMIN_UI_DIR);

  setupDocs(app, env);

  await app.listen({ port: env.PORT, host: '0.0.0.0' });
  new Logger('Bootstrap').log(`${env.APP_NAME} listening on :${env.PORT} (${env.NODE_ENV}) · docs ${env.DOCS_PUBLIC ? 'public' : 'protected'} at /docs`);
}

await bootstrap();
