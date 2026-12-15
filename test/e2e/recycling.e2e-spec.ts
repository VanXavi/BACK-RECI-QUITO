import request from 'supertest';
import { issueSessionToken } from '../../src/modules/recycling/utils/session-token.js';
import { seedStations } from '../helpers/fixtures.js';
import { createTestApp, type TestApp } from '../helpers/create-app.js';

describe('Recycling (e2e, real database)', () => {
  let t: TestApp;
  let stations: Awaited<ReturnType<typeof seedStations>>;
  let access = '';
  const server = () => t.app.getHttpServer();
  const api = (p: string) => `/api/v1/recycling${p}`;
  const auth = () => ({ Authorization: `Bearer ${access}` });
  const token = (code = 'ST-001') => issueSessionToken(process.env.AUTH_SECRET!, code);
  const deliver = (over: Record<string, unknown> = {}) =>
    request(server()).post(api('/deliveries')).set(auth()).send({
      station_id: stations['ST-001']!.id,
      qr_session_token: token(),
      items: [{ material: 'PET', weight_kg: 1 }, { material: 'ALUMINUM', weight_kg: 0.5 }],
      ...over,
    });
  const profile = async () => (await request(server()).get('/api/v1/user/profile').set(auth()).expect(200)).body.data;

  beforeAll(async () => {
    t = await createTestApp();
    stations = await seedStations(t.db);
    const res = await request(server()).post('/api/v1/auth/register').send({
      name: 'Ana', email: 'ana@mail.com', password: 'secret123', password_confirmation: 'secret123', sector: 'Sector Yavirac · Quito',
    }).expect(201);
    access = res.body.data.access_token;
  });
  afterAll(async () => t.close());

  describe('stations', () => {
    it('requires authentication', async () => {
      await request(server()).get(api('/stations')).expect(401);
      await request(server()).get(api('/stations/1')).expect(401);
      await request(server()).get(api('/deliveries')).expect(401);
      await request(server()).post(api('/deliveries')).send({}).expect(401);
    });

    it('lists stations in snake_case with numeric coordinates', async () => {
      const res = await request(server()).get(api('/stations')).set(auth()).expect(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toHaveLength(7);
      expect(res.body.data[0]).toEqual({
        id: stations['ST-001']!.id, code: 'ST-001', name: 'Estación El Labrador', zone: 'NORTE', address: 'a',
        latitude: -0.15892, longitude: -78.48561, status: 'ONLINE', fill_percentage: 0,
        accepted_materials: ['PET', 'ALUMINUM', 'CARDBOARD'], schedule: null, distance_km: null,
      });
    });

    it('filters by zone and sorts by distance when lat/lng are sent', async () => {
      const zone = await request(server()).get(api('/stations?zone=NORTE')).set(auth()).expect(200);
      expect(zone.body.data.map((s: { code: string }) => s.code)).toEqual(['ST-001', 'ST-003']);

      const near = await request(server()).get(api('/stations?lat=-0.1807&lng=-78.4678')).set(auth()).expect(200);
      expect(near.body.data[0]).toMatchObject({ code: 'ST-003' });
      const d = near.body.data.map((s: { distance_km: number }) => s.distance_km);
      expect(d).toEqual([...d].sort((a: number, b: number) => a - b));
      expect(d[0]).toBeGreaterThan(0);
    });

    it('filters by status and radius_km', async () => {
      const st = await request(server()).get(api('/stations?status=FULL')).set(auth()).expect(200);
      expect(st.body.data.map((s: { code: string }) => s.code)).toEqual(['ST-098']);

      const near = await request(server()).get(api('/stations?lat=-0.1807&lng=-78.4678&radius_km=5')).set(auth()).expect(200);
      expect(near.body.data.length).toBeGreaterThan(0);
      expect(near.body.data.length).toBeLessThan(7);
      expect(near.body.data.every((s: { distance_km: number }) => s.distance_km <= 5)).toBe(true);
    });

    it('422 on bad filters: lat without lng, unknown zone, out of range, radius/status', async () => {
      for (const q of ['?lat=-0.18', '?zone=OESTE', '?lat=999&lng=0', '?radius_km=5', '?status=BROKEN', '?lat=0&lng=0&radius_km=0']) {
        const res = await request(server()).get(api(`/stations${q}`)).set(auth()).expect(422);
        expect(res.body.success).toBe(false);
      }
    });

    it('gets one station; 404 unknown; 422 non numeric id', async () => {
      const ok = await request(server()).get(api(`/stations/${stations['ST-012']!.id}`)).set(auth()).expect(200);
      expect(ok.body.data).toMatchObject({ code: 'ST-012', zone: 'SUR', distance_km: null });
      await request(server()).get(api('/stations/9999')).set(auth()).expect(404);
      await request(server()).get(api('/stations/abc')).set(auth()).expect(422);
    });
  });

  describe('deliveries', () => {
    it('registers a delivery, credits points and reflects them in the profile', async () => {
      const before = await profile();
      const res = await deliver().expect(201);
      expect(res.body).toMatchObject({
        success: true,
        data: {
          station: { code: 'ST-001' }, total_weight_kg: 1.5, containers_diverted: 75, base_points: 27,
          rain_bonus_applied: false, rain_bonus_points: 0, points_earned: 27, new_points_balance: before.points_balance + 27,
          items: [{ material: 'PET', units: 40, weight_kg: 1 }, { material: 'ALUMINUM', units: 35, weight_kg: 0.5 }],
        },
      });
      const after = await profile();
      expect(after).toMatchObject({
        points_balance: before.points_balance + 27,
        total_kg_recovered: before.total_kg_recovered + 1.5,
        total_containers_diverted: before.total_containers_diverted + 75,
      });
    });

    it('409 when the qr_session_token was already used', async () => {
      const t1 = token();
      await deliver({ qr_session_token: t1 }).expect(201);
      const res = await deliver({ qr_session_token: t1 }).expect(409);
      expect(res.body).toMatchObject({ success: false, statusCode: 409, message: 'qr_session_token already used' });
    });

    it('422 for forged/foreign tokens and malformed bodies', async () => {
      await deliver({ qr_session_token: issueSessionToken('x'.repeat(40), 'ST-001') }).expect(422);
      await deliver({ qr_session_token: token('ST-003') }).expect(422);
      await deliver({ items: [] }).expect(422);
      await deliver({ items: [{ material: 'GLASS', weight_kg: 1 }] }).expect(422);
      await deliver({ items: [{ material: 'PET', weight_kg: -2 }] }).expect(422);
      await deliver({ items: [{ material: 'PET', weight_kg: 1 }, { material: 'PET', weight_kg: 1 }] }).expect(422);
      await deliver({ station_id: 'one' }).expect(422);
    });

    it('404 unknown station; 409 station in maintenance/full; 422 unaccepted material', async () => {
      await deliver({ station_id: 9999 }).expect(404);
      await deliver({ station_id: stations['ST-099']!.id, qr_session_token: token('ST-099') }).expect(409);
      await deliver({ station_id: stations['ST-098']!.id, qr_session_token: token('ST-098') }).expect(409);
      const res = await deliver({ station_id: stations['ST-097']!.id, qr_session_token: token('ST-097') }).expect(422);
      expect(res.body.message).toMatch(/does not accept: ALUMINUM/);
    });

    it('rejected attempts do not credit anything', async () => {
      const before = await profile();
      await deliver({ qr_session_token: 'garbage-token-value' }).expect(422);
      expect((await profile()).points_balance).toBe(before.points_balance);
    });

    it('history: newest first, paginated, filterable by material, isolated per user', async () => {
      const other = (await request(server()).post('/api/v1/auth/register').send({
        name: 'Otro', email: 'otro@mail.com', password: 'secret123', password_confirmation: 'secret123',
      }).expect(201)).body.data.access_token;

      const all = await request(server()).get(api('/deliveries?per_page=2')).set(auth()).expect(200);
      expect(all.body.data.pagination).toMatchObject({ page: 1, per_page: 2, total: 2, total_pages: 1 });
      expect(all.body.data.items[0]).toMatchObject({ station_code: 'ST-001', station_name: 'Estación El Labrador' });
      const dates = all.body.data.items.map((d: { created_at: string }) => d.created_at);
      expect(dates).toEqual(dates.toSorted((a: string, b: string) => b.localeCompare(a)));

      const pageTwo = await request(server()).get(api('/deliveries?per_page=1&page=2')).set(auth()).expect(200);
      expect(pageTwo.body.data.items).toHaveLength(1);
      expect(pageTwo.body.data.pagination.total_pages).toBe(2);

      expect((await request(server()).get(api('/deliveries?material=CARDBOARD')).set(auth()).expect(200)).body.data.items).toEqual([]);
      expect((await request(server()).get(api('/deliveries?material=PET')).set(auth()).expect(200)).body.data.pagination.total).toBe(2);

      const empty = await request(server()).get(api('/deliveries')).set({ Authorization: `Bearer ${other}` }).expect(200);
      expect(empty.body.data.items).toEqual([]);

      await request(server()).get(api('/deliveries?per_page=100')).set(auth()).expect(422);
      await request(server()).get(api('/deliveries?material=GLASS')).set(auth()).expect(422);
    });
  });
});

describe('Recycling with rain bonus (e2e)', () => {
  let t: TestApp;
  beforeAll(async () => {
    process.env.RAIN_BONUS_ACTIVE = 'true';
    const { resetEnvCache } = await import('../../src/core/config/env.js');
    resetEnvCache();
    t = await createTestApp();
  });
  afterAll(async () => {
    delete process.env.RAIN_BONUS_ACTIVE;
    const { resetEnvCache } = await import('../../src/core/config/env.js');
    resetEnvCache();
    await t.close();
  });

  it('adds the 1.10x bonus as a separate ledger entry', async () => {
    const stations = await seedStations(t.db);
    const server = t.app.getHttpServer();
    const { access_token } = (await request(server).post('/api/v1/auth/register').send({
      name: 'Lluvia', email: 'lluvia@mail.com', password: 'secret123', password_confirmation: 'secret123',
    }).expect(201)).body.data;
    const res = await request(server).post('/api/v1/recycling/deliveries').set('Authorization', `Bearer ${access_token}`).send({
      station_id: stations['ST-001']!.id,
      qr_session_token: issueSessionToken(process.env.AUTH_SECRET!, 'ST-001'),
      items: [{ material: 'ALUMINUM', weight_kg: 2 }],
    }).expect(201);
    expect(res.body.data).toMatchObject({
      base_points: 60, rain_bonus_applied: true, rain_bonus_points: 6, points_earned: 66, new_points_balance: 66,
    });
  });
});
