import { resolve } from 'node:path';
import request from 'supertest';
import { createTestApp, type TestApp } from '../helpers/create-app.js';

describe('Admin UI static serving (e2e)', () => {
  const dir = resolve(import.meta.dirname, '../fixtures/admin-dist');
  let t: TestApp;
  const server = () => t.app.getHttpServer();

  beforeAll(async () => { t = await createTestApp(undefined, { adminUiDir: dir }); });
  afterAll(async () => t.close());

  it('GET /admin/ serves index.html without caching', async () => {
    const res = await request(server()).get('/admin/').expect(200);
    expect(res.text).toContain('ADMIN-SHELL');
    expect(res.headers['content-type']).toMatch(/text\/html/);
    expect(res.headers['cache-control']).toBe('no-cache');
  });

  it('GET /admin (no trailing slash) also reaches the app', async () => {
    const res = await request(server()).get('/admin');
    expect([200, 301, 302, 308]).toContain(res.status);
    if (res.status === 200) expect(res.text).toContain('ADMIN-SHELL');
  });

  it('hashed assets are cached for a year as immutable', async () => {
    const res = await request(server()).get('/admin/assets/app-abc123.js').expect(200);
    expect(res.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(res.headers['content-type']).toMatch(/javascript/);
  });

  it('client-side routes fall back to index.html', async () => {
    for (const path of ['/admin/zonas', '/admin/usuarios/12', '/admin/a/b/c']) {
      const res = await request(server()).get(path).expect(200);
      expect(res.text).toContain('ADMIN-SHELL');
    }
  });

  it('a missing file with an extension is a real 404, not the shell', async () => {
    const res = await request(server()).get('/admin/assets/missing.js').expect(404);
    expect(res.body).toMatchObject({ success: false, statusCode: 404 });
    expect(res.text).not.toContain('ADMIN-SHELL');
  });

  it('does not touch the API: /api/v1/admin/me is still protected JSON and unknown API routes 404', async () => {
    await request(server()).get('/api/v1/admin/me').expect(401);
    const res = await request(server()).get('/api/v1/nope').expect(404);
    expect(res.text).not.toContain('ADMIN-SHELL');
  });

  it('non-GET methods under /admin are not served the shell', async () => {
    await request(server()).post('/admin/zonas').send({}).expect(404);
  });

  it('the panel does not break health probes or docs', async () => {
    await request(server()).get('/health').expect(200);
  });
});

describe('Admin UI disabled or not built (e2e)', () => {
  it('without a build the API still starts and /admin is a 404', async () => {
    const t = await createTestApp(undefined, { adminUiDir: resolve(import.meta.dirname, '../fixtures/does-not-exist') });
    try {
      await request(t.app.getHttpServer()).get('/admin/').expect(404);
      await request(t.app.getHttpServer()).get('/health').expect(200);
    } finally {
      await t.close();
    }
  });
});
