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
