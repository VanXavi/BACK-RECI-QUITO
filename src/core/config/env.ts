import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  APP_NAME: z.string().min(1).default('RECI-QUITO'),
  CORS_ORIGIN: z.string().default('*'),
  AUTH_SECRET: z.string().min(32, 'AUTH_SECRET must be at least 32 characters'),
  RAIN_BONUS_ACTIVE: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  VALIDATOR_API_KEY: z.string().min(16, 'VALIDATOR_API_KEY must be at least 16 characters').optional(),
  WEATHER_MOCK_CONDITION: z.enum(['CLEAR', 'CLOUDY', 'LIGHT_RAIN', 'RAIN', 'STORM']).optional(),
  OPENWEATHER_API_KEY: z.string().min(1).optional(),
  ADMIN_HTTP_LOG: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  ADMIN_UI_ENABLED: z.enum(['true', 'false']).default('true').transform((v) => v === 'true'),
  ADMIN_UI_DIR: z.string().min(1).default('admin/dist'),
  LOG_LEVEL: z.enum(['error', 'warn', 'log', 'debug', 'verbose']).optional(),
  LOG_FORMAT: z.enum(['json', 'pretty']).optional(),
  TRUST_PROXY: z.enum(['true', 'false']).default('false').transform((v) => v === 'true'),
  REDEMPTION_TTL_DAYS: z.coerce.number().int().min(1).max(3650).default(30),
  JOBS_ENABLED: z.enum(['true', 'false']).default('true').transform((v) => v === 'true'),
  CACHE_ENABLED: z.enum(['true', 'false']).default('true').transform((v) => v === 'true'),
  DB_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  ADMIN_EMAILS: z
    .string()
    .default('')
    .transform((v) => [...new Set(v.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean))])
    .pipe(z.array(z.email().max(255))),
  // Vacío (p. ej. `ADMIN_PASSWORD: ${ADMIN_PASSWORD:-}` en docker-compose) equivale a no definirla.
  ADMIN_PASSWORD: z.preprocess((v) => (v === '' ? undefined : v), z.string().min(12, 'ADMIN_PASSWORD must be at least 12 characters').optional()),
  DOCS_PUBLIC: z
    .enum(['true', 'false'])
    .default('false')
    .transform((v) => v === 'true'),
  DOCS_USER: z.string().min(1).optional(),
  DOCS_PASSWORD: z.string().min(1).optional(),
}).refine((env) => env.ADMIN_EMAILS.length === 0 || env.ADMIN_PASSWORD, {
  message: 'ADMIN_PASSWORD is required when ADMIN_EMAILS is set',
  path: ['ADMIN_PASSWORD'],
}).refine((env) => env.DOCS_PUBLIC || (env.DOCS_USER && env.DOCS_PASSWORD), {
  message: 'DOCS_USER and DOCS_PASSWORD are required when DOCS_PUBLIC is not true',
  path: ['DOCS_USER'],
});

export type Env = z.infer<typeof envSchema>;

let cachedEnv: Env | undefined;

function loadEnvFile(): void {
  const envPath = resolve(process.cwd(), '.env');
  if (existsSync(envPath) && typeof process.loadEnvFile === 'function') {
    process.loadEnvFile(envPath);
  }
}

export function validateEnv(source: Record<string, unknown> = process.env): Env {
  const parsed = envSchema.safeParse(source);
  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid environment variables: ${issues}`);
  }
  return parsed.data;
}

export function getEnv(): Env {
  if (!cachedEnv) {
    loadEnvFile();
    cachedEnv = validateEnv();
  }
  return cachedEnv;
}

export function resetEnvCache(): void {
  cachedEnv = undefined;
}
