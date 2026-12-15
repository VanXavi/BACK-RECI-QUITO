// AppModule reads env at import time (ConfigModule.forRoot), so set it before any import.
process.env.DATABASE_URL ??= 'postgresql://postgres:postgres@localhost:5432/reciquito';
process.env.AUTH_SECRET = 'test-secret-value-0123456789abcdef-xyz';
process.env.CORS_ORIGIN ??= '*';
process.env.DOCS_USER ??= 'docs';
process.env.DOCS_PASSWORD ??= 'docs-pass';
