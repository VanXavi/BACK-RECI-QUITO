import { resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../../src/core/database/schema/index.js';

export type TestDb = NodePgDatabase<typeof schema>;

/**
 * In-process PostgreSQL (PGlite) with the real migrations applied. Real SQL, constraints
 * and transactions, no external server. Typed as the node-postgres db the app injects.
 */
export async function createTestDb(): Promise<{ db: TestDb; close: () => Promise<void> }> {
  const client = new PGlite();
  const db = drizzle({ client, schema });
  await migrate(db, { migrationsFolder: resolve(import.meta.dirname, '../../src/core/database/migrations') });
  return { db: db as unknown as TestDb, close: () => client.close() };
}

let counter = 0;
export function uniqueEmail(prefix = 'user'): string {
  counter += 1;
  return `${prefix}${counter}-${Date.now()}@test.local`;
}
