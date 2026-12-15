import { getEnv, resetEnvCache, validateEnv } from './env.js';

describe('env validation', () => {
  const original = { ...process.env };

  afterEach(() => {
    process.env = { ...original };
    resetEnvCache();
  });

  it('applies defaults for non-critical values', () => {
    const env = validateEnv({
      DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/reciquito',
      AUTH_SECRET: 'super-secret-value',
    });

    expect(env.PORT).toBe(3000);
    expect(env.CORS_ORIGIN).toBe('*');
    expect(env.NODE_ENV).toBe('development');
  });

  it('throws on invalid env', () => {
    expect(() =>
      validateEnv({
        DATABASE_URL: '',
        AUTH_SECRET: 'short',
      }),
    ).toThrow(/Invalid environment variables/);
  });

  it('caches getEnv result', () => {
    process.env.DATABASE_URL = 'postgresql://postgres:postgres@localhost:5432/reciquito';
    process.env.AUTH_SECRET = 'super-secret-value';
    const a = getEnv();
    const b = getEnv();
    expect(a).toBe(b);
  });
});
