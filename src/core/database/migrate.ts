import { resolve } from 'node:path';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
import { getEnv } from '../config/env.js';

/**
 * Aplica las migraciones pendientes (idempotente) y termina. Se ejecuta antes de arrancar la API
 * (`bun run start:prod`, Docker) y no necesita drizzle-kit instalado.
 * Carpeta: `MIGRATIONS_DIR` o `src/core/database/migrations` relativa al directorio de trabajo.
 */
const folder = resolve(process.cwd(), process.env.MIGRATIONS_DIR ?? 'src/core/database/migrations');
const pool = new Pool({ connectionString: getEnv().DATABASE_URL, max: 1 });

try {
  await migrate(drizzle({ client: pool }), { migrationsFolder: folder });
  console.log(`Migrations applied from ${folder}`);
} catch (error) {
  console.error('Migration failed:', error);
  process.exitCode = 1;
} finally {
  await pool.end();
}
