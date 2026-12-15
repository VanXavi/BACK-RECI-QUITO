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
      AUTH_SECRET: 'super-secret-value-0123456789abcdef',
      DOCS_PUBLIC: 'true',
    });

    expect(env.PORT).toBe(3000);
    expect(env.APP_NAME).toBe('RECI-QUITO');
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
    process.env.AUTH_SECRET = 'super-secret-value-0123456789abcdef';
    process.env.DOCS_PUBLIC = 'true';
    const a = getEnv();
    const b = getEnv();
    expect(a).toBe(b);
  });
});

describe('docs env', () => {
  const base = {
    DATABASE_URL: 'postgresql://postgres:postgres@localhost:5432/reciquito',
    AUTH_SECRET: 'super-secret-value-0123456789abcdef',
  };
  it('requires credentials unless DOCS_PUBLIC=true', () => {
    expect(() => validateEnv(base)).toThrow(/DOCS_USER/);
    expect(validateEnv({ ...base, DOCS_PUBLIC: 'true' }).DOCS_PUBLIC).toBe(true);
    expect(validateEnv({ ...base, DOCS_USER: 'a', DOCS_PASSWORD: 'b' }).DOCS_PUBLIC).toBe(false);
  });
});
