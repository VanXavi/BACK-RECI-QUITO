import request from 'supertest';
import { resetEnvCache } from '../../src/core/config/env.js';
import { issueSessionToken } from '../../src/modules/recycling/utils/session-token.js';
import { getEnv } from '../../src/core/config/env.js';
import { seedRewards, seedStations } from '../helpers/fixtures.js';
import { createTestApp, type TestApp } from '../helpers/create-app.js';

describe('Admin panel API (e2e, real database)', () => {
  let t: TestApp;
  let adminToken: string;
  let userToken: string;
  const original = { ...process.env };
  const server = () => t.app.getHttpServer();
  const api = (path: string) => `/api/v1/admin${path}`;
  const as = (token: string) => ({ Authorization: `Bearer ${token}` });
  const PASSWORD = 'Password12345!';

  const signIn = async (email: string, password: string) =>
    (await request(server()).post('/api/v1/auth/login').send({ email, password }).expect(200)).body.data.access_token as string;

  beforeAll(async () => {
    process.env.ADMIN_EMAILS = 'admin@app.com';
    process.env.ADMIN_PASSWORD = PASSWORD;
    resetEnvCache();
    t = await createTestApp();
    adminToken = await signIn('admin@app.com', PASSWORD);
    const reg = await request(server()).post('/api/v1/auth/register').send({
      name: 'Ana', email: 'ana@mail.com', password: 'secret123', password_confirmation: 'secret123', sector: 'Sector Yavirac · Quito',
    }).expect(201);
    userToken = reg.body.data.access_token;
  });
  afterAll(async () => {
    await t.close();
    process.env = { ...original };
    resetEnvCache();
  });

  describe('access control on every route', () => {
    const routes: [string, string][] = [
      ['get', '/settings/points'], ['put', '/settings/points'], ['get', '/sector-rules'], ['post', '/sector-rules'],
      ['post', '/sector-rules/preview'], ['patch', '/sector-rules/1'], ['delete', '/sector-rules/1'],
      ['get', '/stations'], ['post', '/stations'], ['patch', '/stations/1'],
      ['get', '/rewards'], ['post', '/rewards'], ['patch', '/rewards/1'],
      ['get', '/metrics'], ['get', '/users'], ['get', '/users/1'], ['get', '/redemptions'], ['get', '/audit-log'],
    ];
    it.each(routes)('%s %s → 401 without token and 403 for a regular user', async (method, path) => {
      const call = (m: string) => (request(server()) as unknown as Record<string, (u: string) => request.Test>)[m]!(api(path));
      await call(method).expect(401);
      await call(method).set(as(userToken)).send({}).expect(403);
    });
  });

  describe('points settings', () => {
    const valid = {
      rates: [
        { material: 'PET', points_per_kg: 20, unit_weight_kg: 0.025 },
        { material: 'ALUMINUM', points_per_kg: 30, unit_weight_kg: 0.014 },
        { material: 'CARDBOARD', points_per_kg: 4, unit_weight_kg: 0.1 },
      ],
      rain_bonus_multiplier: 1.2,
      redemption_ttl_days: 15,
    };

    it('GET returns the seeded values', async () => {
      const res = await request(server()).get(api('/settings/points')).set(as(adminToken)).expect(200);
      expect(res.body.data).toEqual({
        rates: [
          { material: 'PET', points_per_kg: 12, unit_weight_kg: 0.025 },
          { material: 'ALUMINUM', points_per_kg: 30, unit_weight_kg: 0.014 },
          { material: 'CARDBOARD', points_per_kg: 4, unit_weight_kg: 0.1 },
        ],
        rain_bonus_multiplier: 1.1,
        redemption_ttl_days: 30,
      });
    });

    it('422 when values are out of bounds and nothing is saved', async () => {
      const bad = { ...valid, rain_bonus_multiplier: 5 };
      const res = await request(server()).put(api('/settings/points')).set(as(adminToken)).send(bad).expect(422);
      expect(res.body.message.join(' ')).toMatch(/rain_bonus_multiplier/);
      expect((await request(server()).get(api('/settings/points')).set(as(adminToken))).body.data.rain_bonus_multiplier).toBe(1.1);
    });

    it('PUT saves, is audited, and the next delivery pays with the new rate', async () => {
      const st = await seedStations(t.db);
      await request(server()).put(api('/settings/points')).set(as(adminToken)).send(valid).expect(200)
        .expect((r) => expect(r.body.data).toMatchObject({ rain_bonus_multiplier: 1.2, redemption_ttl_days: 15 }));
      const res = await request(server()).post('/api/v1/recycling/deliveries').set(as(userToken)).send({
        station_id: st['ST-001']!.id,
        qr_session_token: issueSessionToken(getEnv().AUTH_SECRET, 'ST-001'),
        items: [{ material: 'PET', weight_kg: 1 }],
      }).expect(201);
      expect(res.body.data).toMatchObject({ base_points: 20, points_earned: 20 });
      const audit = await request(server()).get(api('/audit-log')).set(as(adminToken)).expect(200);
      expect(audit.body.data.items[0]).toMatchObject({ action: 'update', entity: 'points_settings', admin_name: 'admin' });
      expect(audit.body.data.items[0].before.rain_bonus_multiplier).toBe(1.1);
    });
  });

  describe('sector rules', () => {
    it('preview, create, edit and delete drive the resulting zone', async () => {
      const preview = (sector: string) => request(server()).post(api('/sector-rules/preview')).set(as(adminToken)).send({ sector }).expect(200);
      expect((await preview('Cumbayá')).body.data).toMatchObject({ zone: 'VALLES', rule: { keyword: 'cumbay' } });
      expect((await preview('Pifo')).body.data).toMatchObject({ zone: 'CENTRO', rule: null });

      const created = await request(server()).post(api('/sector-rules')).set(as(adminToken)).send({ zone: 'VALLES', keyword: 'Pifo' }).expect(201);
      expect(created.body.data).toMatchObject({ zone: 'VALLES', keyword: 'pifo', enabled: true });
      expect((await preview('Pifo')).body.data.zone).toBe('VALLES');

      const id = created.body.data.id;
      await request(server()).patch(api(`/sector-rules/${id}`)).set(as(adminToken)).send({ enabled: false }).expect(200);
      expect((await preview('Pifo')).body.data.zone).toBe('CENTRO');

      await request(server()).delete(api(`/sector-rules/${id}`)).set(as(adminToken)).expect(204);
      await request(server()).delete(api(`/sector-rules/${id}`)).set(as(adminToken)).expect(404);
    });

    it('422 on empty patch, bad zone and bad id; 404 on a missing rule', async () => {
      await request(server()).patch(api('/sector-rules/1')).set(as(adminToken)).send({}).expect(422);
      await request(server()).post(api('/sector-rules')).set(as(adminToken)).send({ zone: 'OESTE', keyword: 'xx' }).expect(422);
      await request(server()).patch(api('/sector-rules/abc')).set(as(adminToken)).send({ enabled: true }).expect(422);
      await request(server()).patch(api('/sector-rules/999999')).set(as(adminToken)).send({ enabled: true }).expect(404);
    });

    it('a changed rule changes the pluvial zone shown to the user', async () => {
      const before = await request(server()).get('/api/v1/dashboard/pluvial-status').set(as(userToken)).expect(200);
      expect(before.body.data.zone).toBe('CENTRO'); // Sector Yavirac
      const rule = await request(server()).post(api('/sector-rules')).set(as(adminToken)).send({ zone: 'SUR', keyword: 'yavirac', position: 1 }).expect(201);
      const after = await request(server()).get('/api/v1/dashboard/pluvial-status').set(as(userToken)).expect(200);
      expect(after.body.data.zone).toBe('SUR');
      await request(server()).delete(api(`/sector-rules/${rule.body.data.id}`)).set(as(adminToken)).expect(204);
    });
  });

  describe('stations', () => {
    const body = {
      code: 'ST-500', name: 'Parque Metropolitano', zone: 'NORTE', address: 'Av. Simón Bolívar',
      latitude: -0.1774, longitude: -78.4423, accepted_materials: ['PET', 'ALUMINUM'], schedule: '06:00-18:00',
    };
    it('creates (201), rejects a duplicate code (409) and validates input (422)', async () => {
      const res = await request(server()).post(api('/stations')).set(as(adminToken)).send(body).expect(201);
      expect(res.body.data).toMatchObject({ code: 'ST-500', status: 'ONLINE', fill_percentage: 0, latitude: -0.1774, accepted_materials: ['PET', 'ALUMINUM'] });
      await request(server()).post(api('/stations')).set(as(adminToken)).send(body).expect(409);
      await request(server()).post(api('/stations')).set(as(adminToken)).send({ ...body, code: 'ST-501', latitude: 200 }).expect(422);
      await request(server()).post(api('/stations')).set(as(adminToken)).send({ ...body, code: 'bad code!' }).expect(422);
    });

    it('edits status and the public list reflects it; the code cannot be changed', async () => {
      const list = await request(server()).get(api('/stations')).set(as(adminToken)).expect(200);
      const station = list.body.data.find((s: { code: string }) => s.code === 'ST-500');
      const res = await request(server()).patch(api(`/stations/${station.id}`)).set(as(adminToken)).send({ status: 'MAINTENANCE', fill_percentage: 100 }).expect(200);
      expect(res.body.data).toMatchObject({ status: 'MAINTENANCE', fill_percentage: 100, code: 'ST-500' });
      const publicList = await request(server()).get('/api/v1/recycling/stations?status=MAINTENANCE').set(as(userToken)).expect(200);
      expect(publicList.body.data.some((s: { code: string }) => s.code === 'ST-500')).toBe(true);
      await request(server()).patch(api(`/stations/${station.id}`)).set(as(adminToken)).send({ fill_percentage: 101 }).expect(422);
      await request(server()).patch(api('/stations/999999')).set(as(adminToken)).send({ status: 'ONLINE' }).expect(404);
    });
  });

  describe('rewards', () => {
    it('creates, edits and toggles; the public catalog follows', async () => {
      const created = await request(server()).post(api('/rewards')).set(as(adminToken)).send({
        brand: 'Cafetería', title: 'Café gratis', category: 'comida', points_cost: 60, redemption_type: 'COUPON_CODE', original_price: 2.5,
      }).expect(201);
      expect(created.body.data).toMatchObject({ brand: 'Cafetería', points_cost: 60, original_price: 2.5, promo_price: null, is_active: true });
      const id = created.body.data.id;

      const catalog = async () => (await request(server()).get('/api/v1/rewards').set(as(userToken)).expect(200)).body.data as { rewards: { id: number }[] } | { id: number }[];
      const ids = async () => { const c = await catalog(); return (Array.isArray(c) ? c : c.rewards).map((r) => r.id); };
      expect(await ids()).toContain(id);

      await request(server()).patch(api(`/rewards/${id}`)).set(as(adminToken)).send({ points_cost: 90, is_active: false }).expect(200)
        .expect((r) => expect(r.body.data).toMatchObject({ points_cost: 90, is_active: false }));
      expect(await ids()).not.toContain(id);
      expect((await request(server()).get(api('/rewards')).set(as(adminToken))).body.data.some((r: { id: number }) => r.id === id)).toBe(true);

      await request(server()).patch(api(`/rewards/${id}`)).set(as(adminToken)).send({}).expect(422);
      await request(server()).patch(api(`/rewards/${id}`)).set(as(adminToken)).send({ points_cost: 0 }).expect(422);
      await request(server()).patch(api('/rewards/999999')).set(as(adminToken)).send({ is_active: true }).expect(404);
    });
  });

  describe('read-only queries', () => {
    beforeAll(async () => { await seedRewards(t.db).catch(() => undefined); });

    it('metrics has the documented shape', async () => {
      const res = await request(server()).get(api('/metrics')).set(as(adminToken)).expect(200);
      expect(res.body.data).toMatchObject({
        users: expect.any(Number), admins: 1, deliveries: expect.any(Number), points_issued: expect.any(Number),
        redemptions_by_status: { active: expect.any(Number), used: expect.any(Number), expired: expect.any(Number) },
        stations: { total: expect.any(Number), online: expect.any(Number) },
      });
    });

    it('users: pagination, search and detail without secrets', async () => {
      const list = await request(server()).get(api('/users?per_page=1')).set(as(adminToken)).expect(200);
      expect(list.body.data.pagination).toMatchObject({ page: 1, per_page: 1 });
      expect(list.body.data.items).toHaveLength(1);
      const found = await request(server()).get(api('/users?q=ANA')).set(as(adminToken)).expect(200);
      expect(found.body.data.items.map((u: { email: string }) => u.email)).toEqual(['ana@mail.com']);
      expect(JSON.stringify(found.body)).not.toMatch(/password|hash/i);
      const none = await request(server()).get(api('/users?q=%25')).set(as(adminToken)).expect(200);
      expect(none.body.data.items).toHaveLength(0); // "%" se busca literal, no como comodín
      const detail = await request(server()).get(api(`/users/${found.body.data.items[0].id}`)).set(as(adminToken)).expect(200);
      expect(detail.body.data).toMatchObject({ email: 'ana@mail.com', is_admin: false });
      expect(detail.body.data.recent_deliveries.length).toBeGreaterThan(0);
      expect(detail.body.data.recent_transactions.length).toBeGreaterThan(0);
      expect(detail.body.data).not.toHaveProperty('password');
      await request(server()).get(api('/users/999999')).set(as(adminToken)).expect(404);
      await request(server()).get(api('/users?per_page=101')).set(as(adminToken)).expect(422);
    });

    it('redemptions list filters by status and validates it', async () => {
      const res = await request(server()).get(api('/redemptions?status=ACTIVE')).set(as(adminToken)).expect(200);
      expect(res.body.data).toMatchObject({ items: expect.any(Array), pagination: { page: 1, per_page: 20 } });
      await request(server()).get(api('/redemptions?status=NOPE')).set(as(adminToken)).expect(422);
    });

    it('audit log lists the changes made in this suite, newest first', async () => {
      const res = await request(server()).get(api('/audit-log?per_page=100')).set(as(adminToken)).expect(200);
      const entities = new Set(res.body.data.items.map((i: { entity: string }) => i.entity));
      expect(entities).toEqual(new Set(['points_settings', 'sector_rule', 'station', 'reward']));
      const dates = res.body.data.items.map((i: { created_at: string }) => Date.parse(i.created_at));
      expect(dates).toEqual([...dates].sort((a, b) => b - a));
    });
  });
});
