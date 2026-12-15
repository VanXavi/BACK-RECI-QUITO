import request from 'supertest';
import { validateEnv } from '../../src/core/config/env.js';
import { setupDocs } from '../../src/core/docs/setup-docs.js';
import { createTestApp } from '../helpers/create-app.js';

const withDocs = (docsEnv: Record<string, string>) =>
  createTestApp((app) => setupDocs(app, validateEnv({ ...process.env, ...docsEnv })));

describe('API docs (e2e)', () => {
  it('is open when DOCS_PUBLIC=true, serving Scalar and the OpenAPI spec', async () => {
    const t = await withDocs({ DOCS_PUBLIC: 'true' });
    const html = await request(t.app.getHttpServer()).get('/docs').expect(200).expect('Content-Type', /html/);
    expect(html.text).toContain('/docs/openapi.json');
    const spec = await request(t.app.getHttpServer()).get('/docs/openapi.json').expect(200);
    expect(spec.body.info.title).toBe('RECI-QUITO API');
    for (const path of ['/api/v1/auth/register', '/api/v1/auth/login', '/api/v1/user/profile']) {
      expect(spec.body.paths[path]).toBeDefined();
    }
    expect(spec.body.components.securitySchemes.bearer).toMatchObject({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' });
    await t.close();
  });

  it('names the app, describes the auth flow and documents each endpoint with examples', async () => {
    const t = await withDocs({ DOCS_PUBLIC: 'true', APP_NAME: 'MI-APP' });
    const server = t.app.getHttpServer();
    const spec = (await request(server).get('/docs/openapi.json').expect(200)).body;
    expect(spec.info.title).toBe('MI-APP API');
    expect(spec.info.description).toContain('MI-APP');
    expect(spec.info.description).toMatch(/Bearer JWT \+ refresh token/);
    expect((await request(server).get('/docs').expect(200)).text).toContain('MI-APP · API');

    const ops = Object.entries(spec.paths as Record<string, Record<string, any>>).flatMap(([path, methods]) =>
      Object.entries(methods).map(([method, op]) => ({ path, method, op })));
    expect(ops).toHaveLength(39);
    for (const { op, path } of ops) {
      expect(op.summary).toBeTruthy();
      expect(op.description.length).toBeGreaterThan(60);
      expect(op.tags).toHaveLength(1);
      // the liveness probe has a single possible answer
      if (path !== '/health') expect(Object.keys(op.responses).length).toBeGreaterThanOrEqual(2);
    }

    for (const probe of ['/health', '/ready']) expect(ops.find((o) => o.path === probe)!.op.security).toBeUndefined();
    const byPath = (p: string, m: string) => ops.find((o) => o.path === `/api/v1${p}` && o.method === m)!.op;
    // public routes carry no lock; protected ones require the bearer scheme
    for (const [p, m] of [['/auth/register', 'post'], ['/auth/login', 'post'], ['/auth/refresh', 'post']] as const) {
      expect(byPath(p, m).security).toBeUndefined();
    }
    for (const [p, m] of [
      ['/auth/logout', 'post'], ['/user/profile', 'get'], ['/user/profile', 'put'], ['/rewards', 'get'],
      ['/redemptions', 'post'], ['/redemptions', 'get'], ['/dashboard/summary', 'get'], ['/dashboard/pluvial-status', 'get'], ['/redemptions/{id}/mark-used', 'patch'],
    ] as const) {
      expect(byPath(p, m).security).toEqual([{ bearer: [] }]);
    }

    const example = (p: string, m: string) => byPath(p, m).requestBody.content['application/json'].examples.ejemplo.value;
    expect(example('/auth/register', 'post')).toMatchObject({ email: 'ivan@reciquito.ec', password_confirmation: 'Password123!' });
    const ok = byPath('/auth/login', 'post').responses['200'].content['application/json'].schema.example;
    expect(ok).toMatchObject({ success: true, data: { token_type: 'Bearer', expires_in: 900 } });
    const err = byPath('/auth/login', 'post').responses['401'].content['application/json'].schema.example;
    expect(err).toMatchObject({ success: false, statusCode: 401 });
    await t.close();
  });

  it('requires basic auth when not public (page and spec)', async () => {
    const t = await withDocs({ DOCS_PUBLIC: 'false', DOCS_USER: 'admin', DOCS_PASSWORD: 's3cret' });
    const server = t.app.getHttpServer();
    const res = await request(server).get('/docs').expect(401);
    expect(res.headers['www-authenticate']).toMatch(/^Basic/);
    await request(server).get('/docs/openapi.json').expect(401);
    await request(server).get('/docs').auth('admin', 'wrong').expect(401);
    await request(server).get('/docs').auth('wrong', 's3cret').expect(401);
    await request(server).get('/docs').auth('admin', 's3cret').expect(200);
    await request(server).get('/docs/openapi.json').auth('admin', 's3cret').expect(200);
    await t.close();
  });

  it('does not protect the API itself with the docs credentials', async () => {
    const t = await withDocs({ DOCS_PUBLIC: 'false', DOCS_USER: 'admin', DOCS_PASSWORD: 's3cret' });
    await request(t.app.getHttpServer()).get('/api/v1/user/profile').auth('admin', 's3cret').expect(401);
    await t.close();
  });
});
