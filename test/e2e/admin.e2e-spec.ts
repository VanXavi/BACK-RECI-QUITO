import request from 'supertest';
import { resetEnvCache } from '../../src/core/config/env.js';
import { createTestApp, type TestApp } from '../helpers/create-app.js';

describe('Admin (e2e, real database)', () => {
  let t: TestApp;
  const original = { ...process.env };
  const server = () => t.app.getHttpServer();
  const api = (path: string) => `/api/v1${path}`;
  const PASSWORD = 'Password12345!';
  const login = (email: string, password: string) => request(server()).post(api('/auth/login')).send({ email, password });

  beforeAll(async () => {
    process.env.ADMIN_EMAILS = 'Admin@App.com,otro@app.com';
    process.env.ADMIN_PASSWORD = PASSWORD;
    resetEnvCache();
    t = await createTestApp();
  });
  afterAll(async () => {
    await t.close();
    process.env = { ...original };
    resetEnvCache();
  });

  it('every admin from the env can log in with the shared password and sees is_admin: true', async () => {
    for (const email of ['admin@app.com', 'otro@app.com']) {
      const res = await login(email, PASSWORD).expect(200);
      expect(res.body.data.user).toMatchObject({ email, is_admin: true });
      await request(server()).get(api('/admin/me')).set('Authorization', `Bearer ${res.body.data.access_token}`).expect(200)
        .expect((r) => expect(r.body).toEqual({ success: true, data: { id: res.body.data.user.id, name: expect.any(String), email, is_admin: true } }));
    }
  });

  it('a regular user gets is_admin: false and 403 on /admin/me', async () => {
    const reg = await request(server()).post(api('/auth/register')).send({
      name: 'Ana', email: 'ana@mail.com', password: 'secret123', password_confirmation: 'secret123',
    }).expect(201);
    expect(reg.body.data.user.is_admin).toBe(false);
    const res = await request(server()).get(api('/admin/me')).set('Authorization', `Bearer ${reg.body.data.access_token}`).expect(403);
    expect(res.body).toMatchObject({ success: false, statusCode: 403 });
  });

  it('401 without a token', async () => {
    await request(server()).get(api('/admin/me')).expect(401);
  });

  it('cannot self-assign the role through registration', async () => {
    const reg = await request(server()).post(api('/auth/register')).send({
      name: 'Eve', email: 'eve@mail.com', password: 'secret123', password_confirmation: 'secret123', is_admin: true,
    }).expect(201);
    expect(reg.body.data.user.is_admin).toBe(false);
    await request(server()).get(api('/admin/me')).set('Authorization', `Bearer ${reg.body.data.access_token}`).expect(403);
  });

  it('admin email is already taken: registering it returns 409', async () => {
    await request(server()).post(api('/auth/register')).send({
      name: 'Eve', email: 'admin@app.com', password: 'secret123', password_confirmation: 'secret123',
    }).expect(409);
  });

  it('the wrong password does not log in', async () => {
    await login('admin@app.com', 'Password12345?').expect(401);
  });

  it('GET /user/profile exposes is_admin', async () => {
    const res = await login('admin@app.com', PASSWORD);
    const me = await request(server()).get(api('/user/profile')).set('Authorization', `Bearer ${res.body.data.access_token}`);
    expect(me.status).toBe(200);
    expect(me.body.data.is_admin).toBe(true);
  });
});
