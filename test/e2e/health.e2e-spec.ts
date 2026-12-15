import request from 'supertest';
import { createTestApp, type TestApp } from '../helpers/create-app.js';

describe('Health probes (e2e)', () => {
  const lines: string[] = [];
  const sink = {
    log: (m: unknown) => void lines.push(String(m)), warn: (m: unknown) => void lines.push(String(m)),
    error: (m: unknown) => void lines.push(String(m)), debug: () => undefined, verbose: () => undefined, fatal: () => undefined,
  };
  let t: TestApp;
  beforeAll(async () => { t = await createTestApp(undefined, { logger: sink }); });
  afterAll(async () => t.close());
  const http = () => t.app.getHttpServer();

  it('GET /health is public, outside /api/v1 and has no envelope', async () => {
    const res = await request(http()).get('/health').expect(200);
    expect(res.body).toMatchObject({ status: 'ok' });
    expect(typeof res.body.uptime_seconds).toBe('number');
    expect(res.body.success).toBeUndefined();
    await request(http()).get('/api/v1/health').expect(404);
  });

  it('GET /ready checks the database with the standard terminus body', async () => {
    const res = await request(http()).get('/ready').expect(200);
    expect(res.body).toMatchObject({ status: 'ok', info: { database: { status: 'up' } } });
    expect(res.body.success).toBeUndefined();
  });

  it('probes are not rate limited and do not flood the access log', async () => {
    lines.length = 0;
    for (let i = 0; i < 5; i++) await request(http()).get('/health').expect(200);
    await request(http()).get('/ready').expect(200);
    expect(lines.filter((l) => l.includes('/health') || l.includes('/ready'))).toEqual([]);
  });
});

describe('Readiness with an unreachable database', () => {
  it('answers 503 instead of hanging', async () => {
    const t = await createTestApp(undefined, { logger: false, brokenDb: true });
    try {
      const res = await request(t.app.getHttpServer()).get('/ready').expect(503);
      expect(res.body.success).toBe(false);
      expect(res.body.statusCode).toBe(503);
      await request(t.app.getHttpServer()).get('/health').expect(200);
    } finally {
      await t.close();
    }
  });
});
