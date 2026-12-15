import request from 'supertest';
import { createTestApp, type TestApp } from '../helpers/create-app.js';

describe('App bootstrap (e2e)', () => {
  let t: TestApp;
  beforeAll(async () => { t = await createTestApp(); });
  afterAll(async () => t.close());

  it('returns the uniform error body for unknown routes', async () => {
    const response = await request(t.app.getHttpServer()).get('/api/v1/unknown').expect(404);
    expect(response.body).toMatchObject({
      success: false, statusCode: 404, error: 'Not Found', path: '/api/v1/unknown',
    });
    expect(typeof response.body.timestamp).toBe('string');
  });

  it('only serves under the /api/v1 prefix', async () => {
    await request(t.app.getHttpServer()).post('/auth/login').send({}).expect(404);
  });
});

describe('Logging and request ids (e2e)', () => {
  const lines: string[] = [];
  const sink = {
    log: (m: unknown) => void lines.push(`LOG ${String(m)}`),
    warn: (m: unknown) => void lines.push(`WARN ${String(m)}`),
    error: (m: unknown, ...rest: unknown[]) => void lines.push(`ERROR ${String(m)} ${rest.join(' ')}`),
    debug: (m: unknown) => void lines.push(`DEBUG ${String(m)}`),
    verbose: () => undefined,
    fatal: () => undefined,
  };
  let t: TestApp;
  beforeAll(async () => { t = await createTestApp(undefined, { logger: sink }); });
  afterAll(async () => t.close());
  beforeEach(() => { lines.length = 0; });
  const http = () => t.app.getHttpServer();

  it('generates an x-request-id, returns it and writes it in the error body and the log line', async () => {
    const res = await request(http()).get('/api/v1/unknown?secret=1').expect(404);
    const id = res.headers['x-request-id'];
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.body.request_id).toBe(id);
    expect(res.body.path).toBe('/api/v1/unknown');
    expect(lines.some((l) => l.startsWith('WARN') && l.includes('GET /api/v1/unknown 404') && l.includes(`id=${id}`))).toBe(true);
    expect(lines.join('\n')).not.toContain('secret=1');
  });

  it('propagates a sane incoming x-request-id and replaces a hostile one', async () => {
    const ok = await request(http()).get('/api/v1/unknown').set('x-request-id', 'mobile-7f3a.1').expect(404);
    expect(ok.headers['x-request-id']).toBe('mobile-7f3a.1');
    const bad = await request(http()).get('/api/v1/unknown').set('x-request-id', 'x'.repeat(200)).expect(404);
    expect(bad.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    const inj = await request(http()).get('/api/v1/unknown').set('x-request-id', 'a b;rm').expect(404);
    expect(inj.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('logs the flow with user id and business events, and never leaks passwords, tokens or emails', async () => {
    const email = 'secretperson@mail.com';
    const reg = await request(http()).post('/api/v1/auth/register')
      .send({ name: 'Ana', email, password: 'SuperSecret123!', password_confirmation: 'SuperSecret123!' }).expect(201);
    await request(http()).post('/api/v1/auth/login').send({ email, password: 'wrong-password-1' }).expect(401);
    const token = reg.body.data.access_token as string;
    await request(http()).get('/api/v1/user/profile').set('Authorization', `Bearer ${token}`).expect(200);

    const all = lines.join('\n');
    expect(all).toMatch(/LOG User registered user=\d+/);
    expect(all).toMatch(/WARN Login failed reason=bad_password user=\d+/);
    expect(all).toMatch(/LOG POST \/api\/v1\/auth\/register 201 \d+ms anonymous id=/);
    expect(all).toMatch(/LOG GET \/api\/v1\/user\/profile 200 \d+ms user=\d+ id=/);
    expect(all).toMatch(/WARN POST \/api\/v1\/auth\/login 401 /);
    for (const secret of ['SuperSecret123!', 'wrong-password-1', token, reg.body.data.refresh_token, email]) {
      expect(all).not.toContain(secret);
    }
  });
});
