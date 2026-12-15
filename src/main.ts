import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  type NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { StandardSchemaValidationPipe } from '@nestjs/common';
import helmet from '@fastify/helmet';
import compress from '@fastify/compress';
import multipart from '@fastify/multipart';
import { AppModule } from './app.module.js';
import { HttpExceptionFilter } from './core/common/filters/http-exception.filter.js';
import { getEnv } from './core/config/env.js';
import { setupDocs } from './core/docs/setup-docs.js';

async function bootstrap(): Promise<void> {
  const env = getEnv();

  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter(),
  );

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

  app.setGlobalPrefix('api/v1');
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

  setupDocs(app, env);

  await app.listen({ port: env.PORT, host: '0.0.0.0' });
}

await bootstrap();
