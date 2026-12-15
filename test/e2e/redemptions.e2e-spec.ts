import request from 'supertest';
import { resetEnvCache } from '../../src/core/config/env.js';
import { users } from '../../src/core/database/schema/index.js';
import { buildQrPayload } from '../../src/modules/redemptions/utils/codes.js';
import { createTestApp, type TestApp } from '../helpers/create-app.js';
import { seedRewards, setPoints } from '../helpers/fixtures.js';
import { eq } from 'drizzle-orm';

const VALIDATOR_KEY = 'validator-key-0123456789';

describe('Rewards + redemptions (e2e, real database)', () => {
  let t: TestApp;
  let rw: Awaited<ReturnType<typeof seedRewards>>;
  const server = () => t.app.getHttpServer();
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
  let seq = 0;

  const newUser = async (points: number) => {
    seq += 1;
    const res = await request(server()).post('/api/v1/auth/register').send({
      name: `User ${seq}`, email: `u${seq}@mail.com`, password: 'secret123', password_confirmation: 'secret123',
    }).expect(201);
    await setPoints(t.db, res.body.data.user.id, points);
    return { id: res.body.data.user.id as number, token: res.body.data.access_token as string };
  };
  const redeem = (token: string, rewardId: number) =>
    request(server()).post('/api/v1/redemptions').set(bearer(token)).send({ reward_id: rewardId });
  const balance = async (id: number) => (await t.db.select().from(users).where(eq(users.id, id)))[0]!.pointsBalance;

  beforeAll(async () => {
    process.env.VALIDATOR_API_KEY = VALIDATOR_KEY;
    resetEnvCache();
    t = await createTestApp();
    rw = await seedRewards(t.db);
  });
  afterAll(async () => {
    delete process.env.VALIDATOR_API_KEY;
    resetEnvCache();
    await t.close();
  });

  it('every endpoint requires authentication', async () => {
    for (const [method, path] of [
      ['get', '/rewards'], ['get', '/rewards/1'], ['post', '/redemptions'], ['get', '/redemptions'],
      ['get', '/redemptions/1'], ['patch', '/redemptions/1/mark-used'],
    ] as const) {
      await request(server())[method](`/api/v1${path}`).expect(401);
    }
  });

  describe('catalog', () => {
    it('GET /rewards: active catalog in snake_case with user_active_count and can_afford', async () => {
      const u = await newUser(200);
      await redeem(u.token, rw['Metro de Quito']!.id).expect(201);
      const res = await request(server()).get('/api/v1/rewards').set(bearer(u.token)).expect(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data.map((r: { brand: string }) => r.brand)).toEqual(['Metro de Quito', 'Kobe Sushi & Rolls', 'Multicines', 'KFC Ecuador']);
      expect(res.body.data[0]).toMatchObject({
        points_cost: 80, original_price: 0.45, promo_price: null, redemption_type: 'QR_TICKET', user_active_count: 1, can_afford: true,
      });
      expect(res.body.data[1]).toMatchObject({ brand: 'Kobe Sushi & Rolls', original_price: 24, promo_price: 12, can_afford: false });
    });

    it('filters by category; 422 on an unknown category', async () => {
      const u = await newUser(0);
      const res = await request(server()).get('/api/v1/rewards?category=cine').set(bearer(u.token)).expect(200);
      expect(res.body.data.map((r: { brand: string }) => r.brand)).toEqual(['Multicines']);
      expect((await request(server()).get('/api/v1/rewards?category=all').set(bearer(u.token)).expect(200)).body.data).toHaveLength(4);
      await request(server()).get('/api/v1/rewards?category=juegos').set(bearer(u.token)).expect(422);
    });

    it('GET /rewards/:id: detail with locations and the user’s active redemptions; 404/422', async () => {
      const u = await newUser(500);
      const r1 = (await redeem(u.token, rw['Metro de Quito']!.id).expect(201)).body.data;
      const res = await request(server()).get(`/api/v1/rewards/${rw['Metro de Quito']!.id}`).set(bearer(u.token)).expect(200);
      expect(res.body.data).toMatchObject({ locations: ['Quitumbe', 'El Labrador'], user_active_count: 1 });
      expect(res.body.data.active_redemptions).toEqual([
        expect.objectContaining({ id: r1.redemption_id, qr_payload: r1.qr_payload, coupon_code: null, status: 'ACTIVE' }),
      ]);
      await request(server()).get('/api/v1/rewards/9999').set(bearer(u.token)).expect(404);
      await request(server()).get(`/api/v1/rewards/${rw['Retirada']!.id}`).set(bearer(u.token)).expect(404);
      await request(server()).get('/api/v1/rewards/abc').set(bearer(u.token)).expect(422);
    });
  });

  describe('redeem', () => {
    it('QR ticket matches the documented response and payload format', async () => {
      const u = await newUser(240);
      const res = await redeem(u.token, rw['Metro de Quito']!.id).expect(201);
      expect(res.body).toMatchObject({
        success: true,
        data: { reward_title: '1 Viaje en el Metro de Quito', redemption_type: 'QR_TICKET', coupon_code: null, status: 'ACTIVE', points_spent: 80, new_points_balance: 160 },
      });
      const { redemption_id, unique_uuid, qr_payload } = res.body.data;
      expect(unique_uuid).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
      expect(qr_payload).toBe(buildQrPayload(process.env.AUTH_SECRET!, redemption_id, unique_uuid));
      expect(qr_payload).toMatch(/^RQ-METRO\|\d+\|[0-9a-f-]{36}\|[0-9a-f]{12}$/);
    });

    it('coupon has 10 chars (8 letters + 2 digits, no 0/1/O/I) and no qr_payload', async () => {
      const u = await newUser(150);
      const res = await redeem(u.token, rw['Kobe Sushi & Rolls']!.id).expect(201);
      expect(res.body.data).toMatchObject({ redemption_type: 'COUPON_CODE', qr_payload: null, new_points_balance: 0 });
      expect(res.body.data.coupon_code).toMatch(/^[A-HJ-NP-Z2-9]{10}$/);
    });

    it('the same reward can be redeemed several times with distinct identifiers', async () => {
      const u = await newUser(900);
      const results = await Promise.all([1, 2, 3].map(() => redeem(u.token, rw['KFC Ecuador']!.id).expect(201)));
      expect(new Set(results.map((r) => r.body.data.coupon_code)).size).toBe(3);
      expect(new Set(results.map((r) => r.body.data.unique_uuid)).size).toBe(3);
      expect(await balance(u.id)).toBe(0);
      const profile = await request(server()).get('/api/v1/user/profile').set(bearer(u.token)).expect(200);
      expect(profile.body.data).toMatchObject({ points_balance: 0, active_coupons_count: 3 });
    });

    it('insufficient points → 422 and nothing is spent; unknown reward 404; bad body 422', async () => {
      const u = await newUser(79);
      const res = await redeem(u.token, rw['Metro de Quito']!.id).expect(422);
      expect(res.body).toMatchObject({ success: false, statusCode: 422 });
      expect(res.body.message).toMatch(/Insufficient points/);
      await redeem(u.token, 9999).expect(404);
      await request(server()).post('/api/v1/redemptions').set(bearer(u.token)).send({}).expect(422);
      await request(server()).post('/api/v1/redemptions').set(bearer(u.token)).send({ reward_id: '1' }).expect(422);
      expect(await balance(u.id)).toBe(79);
    });

    it('double tap over HTTP: only as many succeed as the balance allows', async () => {
      const u = await newUser(160);
      const statuses = (await Promise.all(Array.from({ length: 5 }, () => redeem(u.token, rw['Metro de Quito']!.id)))).map((r) => r.status);
      expect(statuses.filter((s) => s === 201)).toHaveLength(2);
      expect(statuses.filter((s) => s === 422)).toHaveLength(3);
      expect(await balance(u.id)).toBe(0);
    });

    it('Idempotency-Key: a retry returns the same redemption and charges once; reuse with another reward is 422', async () => {
      const u = await newUser(240);
      const key = '6f0c1f3e-52a1-4c7e-9a64-0b8f1b2d7a10';
      const send = (rewardId: number) =>
        request(server()).post('/api/v1/redemptions').set(bearer(u.token)).set('Idempotency-Key', key).send({ reward_id: rewardId });
      const first = await send(rw['Metro de Quito']!.id).expect(201);
      const retry = await send(rw['Metro de Quito']!.id).expect(201);
      expect(retry.body.data).toEqual(first.body.data);
      expect(await balance(u.id)).toBe(160);
      const other = await send(rw['Kobe Sushi & Rolls']!.id).expect(422);
      expect(other.body.message).toMatch(/different request/);
      expect(await balance(u.id)).toBe(160);
    });

    it('a malformed Idempotency-Key is 422 and spends nothing', async () => {
      const u = await newUser(240);
      const res = await request(server()).post('/api/v1/redemptions').set(bearer(u.token)).set('Idempotency-Key', 'short')
        .send({ reward_id: rw['Metro de Quito']!.id }).expect(422);
      expect(res.body.success).toBe(false);
      expect(await balance(u.id)).toBe(240);
    });

    it('the response exposes a 30-day expires_at', async () => {
      const u = await newUser(100);
      const res = await redeem(u.token, rw['Metro de Quito']!.id).expect(201);
      const detail = await request(server()).get(`/api/v1/redemptions/${res.body.data.redemption_id}`).set(bearer(u.token)).expect(200);
      const days = (new Date(detail.body.data.expires_at).getTime() - Date.now()) / 86_400_000;
      expect(days).toBeGreaterThan(29.9);
      expect(days).toBeLessThan(30.1);
    });
  });

  describe('list / get', () => {
    it('lists own redemptions with filters; get is private to the owner', async () => {
      const u = await newUser(1000);
      const other = await newUser(1000);
      const metro = (await redeem(u.token, rw['Metro de Quito']!.id).expect(201)).body.data;
      const kobe = (await redeem(u.token, rw['Kobe Sushi & Rolls']!.id).expect(201)).body.data;
      await redeem(other.token, rw['Metro de Quito']!.id).expect(201);
      await request(server()).patch(`/api/v1/redemptions/${metro.redemption_id}/mark-used`).set(bearer(u.token)).expect(200);

      const all = await request(server()).get('/api/v1/redemptions').set(bearer(u.token)).expect(200);
      expect(all.body.data.map((r: { id: number }) => r.id)).toEqual([kobe.redemption_id, metro.redemption_id]);
      expect(all.body.data[0]).toMatchObject({
        coupon_code: kobe.coupon_code, status: 'ACTIVE', reward: { brand: 'Kobe Sushi & Rolls', redemption_type: 'COUPON_CODE', category: 'comida' },
      });
      const active = await request(server()).get('/api/v1/redemptions?status=ACTIVE').set(bearer(u.token)).expect(200);
      expect(active.body.data.map((r: { id: number }) => r.id)).toEqual([kobe.redemption_id]);
      const byReward = await request(server()).get(`/api/v1/redemptions?reward_id=${rw['Metro de Quito']!.id}`).set(bearer(u.token)).expect(200);
      expect(byReward.body.data.map((r: { id: number }) => r.id)).toEqual([metro.redemption_id]);
      await request(server()).get('/api/v1/redemptions?status=DONE').set(bearer(u.token)).expect(422);

      const one = await request(server()).get(`/api/v1/redemptions/${kobe.redemption_id}`).set(bearer(u.token)).expect(200);
      expect(one.body.data).toMatchObject({ id: kobe.redemption_id, coupon_code: kobe.coupon_code });
      await request(server()).get(`/api/v1/redemptions/${kobe.redemption_id}`).set(bearer(other.token)).expect(404);
      await request(server()).get('/api/v1/redemptions/99999').set(bearer(u.token)).expect(404);
      await request(server()).get('/api/v1/redemptions/abc').set(bearer(u.token)).expect(422);
    });
  });

  describe('mark-used', () => {
    it('owner consumes once; second time 409', async () => {
      const u = await newUser(100);
      const r = (await redeem(u.token, rw['Metro de Quito']!.id).expect(201)).body.data;
      const url = `/api/v1/redemptions/${r.redemption_id}/mark-used`;
      const first = await request(server()).patch(url).set(bearer(u.token)).expect(200);
      expect(first.body.data).toMatchObject({ id: r.redemption_id, status: 'USED' });
      expect(first.body.data.used_at).toBeTruthy();
      const again = await request(server()).patch(url).set(bearer(u.token)).expect(409);
      expect(again.body).toMatchObject({ success: false, statusCode: 409 });
      expect(again.body.message).toMatch(/already used/);
    });

    it('simultaneous scans: one 200, the rest 409', async () => {
      const u = await newUser(100);
      const r = (await redeem(u.token, rw['Metro de Quito']!.id).expect(201)).body.data;
      const scans = await Promise.all(Array.from({ length: 5 }, () =>
        request(server()).patch(`/api/v1/redemptions/${r.redemption_id}/mark-used`).set({ 'X-Validator-Key': VALIDATOR_KEY })));
      expect(scans.filter((s) => s.status === 200)).toHaveLength(1);
      expect(scans.filter((s) => s.status === 409)).toHaveLength(4);
    });

    it('another user cannot mark it (404), but the validator key can, on any user', async () => {
      const owner = await newUser(100);
      const other = await newUser(0);
      const r = (await redeem(owner.token, rw['Metro de Quito']!.id).expect(201)).body.data;
      const url = `/api/v1/redemptions/${r.redemption_id}/mark-used`;
      await request(server()).patch(url).set(bearer(other.token)).expect(404);
      await request(server()).patch(url).set({ 'X-Validator-Key': 'wrong-key-0123456789' }).expect(401);
      const ok = await request(server()).patch(url).set({ 'X-Validator-Key': VALIDATOR_KEY }).expect(200);
      expect(ok.body.data.status).toBe('USED');
      await request(server()).patch('/api/v1/redemptions/99999/mark-used').set({ 'X-Validator-Key': VALIDATOR_KEY }).expect(404);
    });

    it('the validator key is useless anywhere else', async () => {
      const key = { 'X-Validator-Key': VALIDATOR_KEY };
      await request(server()).get('/api/v1/redemptions').set(key).expect(401);
      await request(server()).get('/api/v1/user/profile').set(key).expect(401);
      await request(server()).post('/api/v1/redemptions').set(key).send({ reward_id: 1 }).expect(401);
      await request(server()).get('/api/v1/rewards').set(key).expect(401);
    });
  });

  it('full journey: redeem → show → validator scans → profile no longer lists it as active', async () => {
    const u = await newUser(240);
    const r = (await redeem(u.token, rw['Metro de Quito']!.id).expect(201)).body.data;
    let profile = (await request(server()).get('/api/v1/user/profile').set(bearer(u.token)).expect(200)).body.data;
    expect(profile).toMatchObject({ points_balance: 160, active_coupons_count: 1 });
    expect(profile.active_coupons[0].qr_payload).toBe(r.qr_payload);

    await request(server()).patch(`/api/v1/redemptions/${r.redemption_id}/mark-used`).set({ 'X-Validator-Key': VALIDATOR_KEY }).expect(200);
    profile = (await request(server()).get('/api/v1/user/profile').set(bearer(u.token)).expect(200)).body.data;
    expect(profile).toMatchObject({ points_balance: 160, active_coupons_count: 0 });
  });
});

describe('Validator key disabled', () => {
  it('without VALIDATOR_API_KEY the header authenticates nothing', async () => {
    delete process.env.VALIDATOR_API_KEY;
    resetEnvCache();
    const t = await createTestApp();
    await request(t.app.getHttpServer()).patch('/api/v1/redemptions/1/mark-used').set({ 'X-Validator-Key': 'anything-anything-123' }).expect(401);
    await t.close();
  });
});
