import { StandardSchemaValidationPipe, type LoggerService } from '@nestjs/common';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { Test } from '@nestjs/testing';
import { ThrottlerStorage } from '@nestjs/throttler';
import { getDrizzleToken } from '@nestjs/drizzle';
import { AppModule } from '../../src/app.module.js';
import { registerAdminUi } from '../../src/core/http/admin-ui.js';
import { createFastifyAdapter } from '../../src/core/http/fastify-adapter.js';
import { HttpExceptionFilter } from '../../src/core/common/filters/http-exception.filter.js';
import { createTestDb, type TestDb } from './test-db.js';

export type TestApp = { app: NestFastifyApplication; db: TestDb; close: () => Promise<void> };

/** Full application on an in-process PostgreSQL with the real migrations (no mocks of our own code). */
export async function createTestApp(
  configure?: (app: NestFastifyApplication) => void,
  options: { throttle?: boolean; logger?: false | LoggerService; brokenDb?: boolean; adminUiDir?: string } = {},
): Promise<TestApp> {
  const { db, close: closeDb } = await createTestDb();
  // Rate limiting is covered by its own test; elsewhere it would only make suites order-dependent.
  const builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(getDrizzleToken())
    .useValue(
      options.brokenDb
        ? // Simula una base caída para la sonda /ready: `execute` (SELECT 1) falla, el resto funciona.
          new Proxy(db, {
            get: (target, prop) =>
              prop === 'execute' ? () => Promise.reject(new Error('connection refused')) : Reflect.get(target, prop),
          })
        : db,
    );
  if (!options.throttle) {
    builder.overrideProvider(ThrottlerStorage).useValue({
      increment: async () => ({ totalHits: 1, timeToExpire: 0, isBlocked: false, timeToBlockExpire: 0 }),
    });
  }
  const moduleRef = await builder.compile();

  const app = moduleRef.createNestApplication<NestFastifyApplication>(createFastifyAdapter());
  app.useLogger(options.logger ?? false);
  app.setGlobalPrefix('api/v1', { exclude: ['health', 'ready'] });
  app.useGlobalPipes(new StandardSchemaValidationPipe({ errorHttpStatusCode: 422 }));
  app.useGlobalFilters(new HttpExceptionFilter());
  configure?.(app);
  if (options.adminUiDir) await registerAdminUi(app, options.adminUiDir);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return {
    app,
    db,
    close: async () => {
      await app.close();
      await closeDb().catch(() => undefined);
    },
  };
}
