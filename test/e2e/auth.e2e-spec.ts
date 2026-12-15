import { randomUUID } from 'node:crypto';
import request from 'supertest';
import { redemptions, rewards } from '../../src/core/database/schema/index.js';
import { createTestApp, type TestApp } from '../helpers/create-app.js';

describe('Auth + profile (e2e, real database)', () => {
  let t: TestApp;
  const server = () => t.app.getHttpServer();
  const api = (path: string) => `/api/v1${path}`;
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  const register = (over: Record<string, unknown> = {}) =>
    request(server()).post(api('/auth/register')).send({
      name: 'Ana', email: `ana${Math.random().toString(36).slice(2)}@mail.com`,
      password: 'secret123', password_confirmation: 'secret123', sector: 'Sector Yavirac · Quito', ...over,
    });

  beforeAll(async () => { t = await createTestApp(); });
  afterAll(async () => t.close());

  describe('register', () => {
    it('201 with the documented shape and no password leak', async () => {
      const res = await register().expect(201);
      expect(res.body).toMatchObject({
        success: true,
        data: { token_type: 'Bearer', user: { name: 'Ana', points_balance: 0, sector: 'Sector Yavirac · Quito' } },
      });
      expect(typeof res.body.data.access_token).toBe('string');
      expect(typeof res.body.data.refresh_token).toBe('string');
      expect(res.body.data.user).not.toHaveProperty('password');
    });

    it('409 on a duplicate email (case-insensitive)', async () => {
      const email = `dup${Date.now()}@mail.com`;
      await register({ email }).expect(201);
      const res = await register({ email: email.toUpperCase() }).expect(409);
      expect(res.body).toMatchObject({ success: false, statusCode: 409 });
    });

    it('422 on mismatched confirmation, weak password or bad email', async () => {
      await register({ password_confirmation: 'different1' }).expect(422);
      await register({ password: 'short', password_confirmation: 'short' }).expect(422);
      const res = await register({ email: 'not-an-email' }).expect(422);
      expect(res.body).toMatchObject({ success: false, statusCode: 422 });
    });
  });

  describe('login', () => {
    it('200 with tokens; wrong password and unknown user both 401 with the same message', async () => {
      const email = `login${Date.now()}@mail.com`;
      await register({ email }).expect(201);
      const ok = await request(server()).post(api('/auth/login')).send({ email, password: 'secret123' }).expect(200);
      expect(ok.body.data.access_token).toBeTruthy();

      const wrong = await request(server()).post(api('/auth/login')).send({ email, password: 'badbadbad' }).expect(401);
      const unknown = await request(server()).post(api('/auth/login')).send({ email: 'x@mail.com', password: 'secret123' }).expect(401);
      expect(wrong.body.message).toBe(unknown.body.message);
    });
  });

  describe('protected routes', () => {
    it('401 without a token, with garbage, and with a refresh token used as bearer', async () => {
      await request(server()).get(api('/user/profile')).expect(401);
      await request(server()).get(api('/user/profile')).set(bearer('garbage')).expect(401);
      const { body } = await register().expect(201);
      await request(server()).get(api('/user/profile')).set(bearer(body.data.refresh_token)).expect(401);
    });

    it('unknown routes still return the formatted 404', async () => {
      const res = await request(server()).get(api('/nope')).expect(404);
      expect(res.body).toMatchObject({ success: false, statusCode: 404, path: '/api/v1/nope' });
    });
  });

  describe('profile', () => {
    it('GET returns metrics, level and active coupons (only ACTIVE)', async () => {
      const { body } = await register().expect(201);
      const token = body.data.access_token as string;
      const userId = body.data.user.id as number;
      const [reward] = await t.db.insert(rewards).values({
        brand: 'Metro de Quito', title: '1 Viaje', category: 'transporte', pointsCost: 80, redemptionType: 'QR_TICKET',
      }).returning();
      await t.db.insert(redemptions).values([
        { userId, rewardId: reward!.id, uniqueUuid: randomUUID(), qrSignature: 's', pointsSpent: 80, qrPayload: 'RQ-METRO|1|x|y' },
        { userId, rewardId: reward!.id, uniqueUuid: randomUUID(), qrSignature: 's', pointsSpent: 80, status: 'USED' },
      ]);

      const res = await request(server()).get(api('/user/profile')).set(bearer(token)).expect(200);
      expect(res.body.data).toMatchObject({
        id: userId, points_balance: 0, total_kg_recovered: 0, total_containers_diverted: 0,
        level: { name: 'Semilla', next_at: 10 }, active_coupons_count: 1,
      });
      expect(res.body.data.active_coupons[0]).toMatchObject({ brand: 'Metro de Quito', redemption_type: 'QR_TICKET' });
      expect(res.body.data).not.toHaveProperty('password');
    });

    it('PUT updates name/sector; 422 on empty body', async () => {
      const { body } = await register().expect(201);
      const token = body.data.access_token as string;
      const res = await request(server()).put(api('/user/profile')).set(bearer(token))
        .send({ name: 'Ana María', sector: 'Sector Centro' }).expect(200);
      expect(res.body.data).toMatchObject({ name: 'Ana María', sector: 'Sector Centro' });
      await request(server()).put(api('/user/profile')).set(bearer(token)).send({}).expect(422);
    });

    it('PUT password: wrong current is 403; right one changes it and signs out everywhere', async () => {
      const email = `pw${Date.now()}@mail.com`;
      const { body } = await register({ email }).expect(201);
      const token = body.data.access_token as string;
      const refresh = body.data.refresh_token as string;
      const change = (current: string) => request(server()).put(api('/user/profile')).set(bearer(token))
        .send({ current_password: current, new_password: 'brand-new-1', new_password_confirmation: 'brand-new-1' });

      await change('wrong-pass1').expect(403);
      await change('secret123').expect(200);

      await request(server()).post(api('/auth/login')).send({ email, password: 'secret123' }).expect(401);
      await request(server()).post(api('/auth/login')).send({ email, password: 'brand-new-1' }).expect(200);
      await request(server()).post(api('/auth/refresh')).send({ refresh_token: refresh }).expect(401);
    });
  });

  describe('refresh + logout', () => {
    it('rotates refresh tokens; reusing a spent one revokes the whole family', async () => {
      const { body } = await register().expect(201);
      const first = body.data.refresh_token as string;

      const rotated = await request(server()).post(api('/auth/refresh')).send({ refresh_token: first }).expect(200);
      expect(rotated.body.data).toMatchObject({ token_type: 'Bearer' });
      const second = rotated.body.data.refresh_token as string;
      expect(second).not.toBe(first);

      await request(server()).post(api('/auth/refresh')).send({ refresh_token: first }).expect(401); // reuse
      await request(server()).post(api('/auth/refresh')).send({ refresh_token: second }).expect(401); // family revoked
    });

    it('logout with refresh_token revokes only that session', async () => {
      const email = `lo${Date.now()}@mail.com`;
      const a = (await register({ email }).expect(201)).body.data;
      const b = (await request(server()).post(api('/auth/login')).send({ email, password: 'secret123' }).expect(200)).body.data;

      await request(server()).post(api('/auth/logout')).set(bearer(a.access_token)).send({ refresh_token: a.refresh_token }).expect(204);

      await request(server()).post(api('/auth/refresh')).send({ refresh_token: a.refresh_token }).expect(401);
      await request(server()).post(api('/auth/refresh')).send({ refresh_token: b.refresh_token }).expect(200);
    });

    it('logout without a body revokes every session; requires a bearer token', async () => {
      const email = `lo2${Date.now()}@mail.com`;
      const a = (await register({ email }).expect(201)).body.data;
      const b = (await request(server()).post(api('/auth/login')).send({ email, password: 'secret123' }).expect(200)).body.data;

      await request(server()).post(api('/auth/logout')).expect(401);
      await request(server()).post(api('/auth/logout')).set(bearer(a.access_token)).expect(204);

      await request(server()).post(api('/auth/refresh')).send({ refresh_token: a.refresh_token }).expect(401);
      await request(server()).post(api('/auth/refresh')).send({ refresh_token: b.refresh_token }).expect(401);
    });

    it('422 when refresh_token is missing', async () => {
      await request(server()).post(api('/auth/refresh')).send({}).expect(422);
    });
  });
});

describe('Rate limiting (e2e)', () => {
  let t: TestApp;
  beforeAll(async () => { t = await createTestApp(undefined, { throttle: true }); });
  afterAll(async () => t.close());

  it('login returns 429 after 10 attempts per minute', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 12; i++) {
      const res = await request(t.app.getHttpServer())
        .post('/api/v1/auth/login').send({ email: 'z@mail.com', password: 'wrong-pass' });
      statuses.push(res.status);
    }
    expect(statuses.slice(0, 10).every((s) => s === 401)).toBe(true);
    expect(statuses.slice(10)).toEqual([429, 429]);
  });

  it('sends the uniform error body on 429', async () => {
    const res = await request(t.app.getHttpServer())
      .post('/api/v1/auth/login').send({ email: 'z@mail.com', password: 'wrong-pass' }).expect(429);
    expect(res.body).toMatchObject({ success: false, statusCode: 429 });
  });
});
