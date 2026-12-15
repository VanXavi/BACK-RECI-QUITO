import { Global, Inject, Injectable, Module, type OnApplicationShutdown } from '@nestjs/common';
import { DrizzleModule } from '@nestjs/drizzle';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { getEnv } from '../config/env.js';
import * as schema from './schema/index.js';

export const DB_POOL = Symbol('DB_POOL');

/** Cierra el pool al apagar (SIGTERM): las transacciones en vuelo terminan y luego se liberan las conexiones. */
@Injectable()
class PoolShutdown implements OnApplicationShutdown {
  constructor(@Inject(DB_POOL) private readonly pool: Pool) {}

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}

@Module({
  providers: [
    {
      provide: DB_POOL,
      useFactory: () => {
        const env = getEnv();
        return new Pool({ connectionString: env.DATABASE_URL, max: env.DB_POOL_MAX });
      },
    },
    PoolShutdown,
  ],
  exports: [DB_POOL],
})
class DatabasePoolModule {}

@Global()
@Module({
  imports: [
    DrizzleModule.forRootAsync({
      imports: [DatabasePoolModule],
      inject: [DB_POOL],
      useFactory: (pool: Pool) => ({ db: drizzle({ client: pool, schema }) }),
    }),
  ],
  exports: [DrizzleModule],
})
export class DatabaseModule {}
