import { Global, Module } from '@nestjs/common';
import { DrizzleModule } from '@nestjs/drizzle';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { getEnv } from '../config/env.js';
import * as schema from './schema/index.js';

@Global()
@Module({
  imports: [
    DrizzleModule.forRootAsync({
      useFactory: () => {
        const env = getEnv();
        const pool = new Pool({
          connectionString: env.DATABASE_URL,
        });
        const db = drizzle({ client: pool, schema });
        return { db };
      },
    }),
  ],
  exports: [DrizzleModule],
})
export class DatabaseModule {}
