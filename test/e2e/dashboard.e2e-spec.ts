import request from 'supertest';
import { resetEnvCache } from '../../src/core/config/env.js';
import { issueSessionToken } from '../../src/modules/recycling/utils/session-token.js';
import { createTestApp, type TestApp } from '../helpers/create-app.js';
import { seedRewards, seedStations, setPoints } from '../helpers/fixtures.js';

describe('Dashboard (e2e, real database)', () => {
  let t: TestApp;
  let stations: Awaited<ReturnType<typeof seedStations>>;
  const server = () => t.app.getHttpServer();
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
  let seq = 0;

  const sky = (condition: string) => { process.env.WEATHER_MOCK_CONDITION = condition; resetEnvCache(); };
  const newUser = async (points: number, sector?: string) => {
    seq += 1;
    const res = await request(server()).post('/api/v1/auth/register').send({
      name: `User ${seq}`, email: `d${seq}@mail.com`, password: 'secret123', password_confirmation: 'secret123', sector,
    }).expect(201);
    await setPoints(t.db, res.body.data.user.id, points);
    return { id: res.body.data.user.id as number, token: res.body.data.access_token as string };
  };
  const deliver = (token: string) =>
    request(server()).post('/api/v1/recycling/deliveries').set(bearer(token)).send({
      station_id: stations['ST-001']!.id,
      qr_session_token: issueSessionToken(process.env.AUTH_SECRET!, 'ST-001'),
      items: [{ material: 'ALUMINUM', weight_kg: 2 }],
    });

  beforeAll(async () => {
    t = await createTestApp();
    stations = await seedStations(t.db);
    await seedRewards(t.db);
  });
  afterAll(async () => { sky('CLEAR'); await t.close(); });

  it('requires authentication', async () => {
    await request(server()).get('/api/v1/dashboard/summary').expect(401);
    await request(server()).get('/api/v1/dashboard/pluvial-status').expect(401);
  });

  describe('GET /dashboard/summary', () => {
    it('shows balance, goal, quick rewards and the empty history for a new user', async () => {
      const u = await newUser(240);
      const res = await request(server()).get('/api/v1/dashboard/summary').set(bearer(u.token)).expect(200);
      expect(res.body.success).toBe(true);
      expect(res.body.data).toMatchObject({
        user: { id: u.id }, points_balance: 240, total_kg_recovered: 0, total_containers_diverted: 0,
        level: { name: 'Semilla', next_at: 10 },
        next_goal: { reward: { brand: 'KFC Ecuador', points_cost: 300 }, points_needed: 60, progress_pct: 80 },
        recent_deliveries: [],
      });
      expect(res.body.data.quick_rewards.map((r: { brand: string }) => r.brand)).toEqual(['Metro de Quito', 'Kobe Sushi & Rolls', 'Multicines']);
      expect(res.body.data.quick_rewards[0]).toMatchObject({ points_cost: 80, redemption_type: 'QR_TICKET', can_afford: true });
    });

    it('updates after a delivery and after a redemption', async () => {
      sky('CLEAR');
      const u = await newUser(0);
      await deliver(u.token).expect(201);
      let s = (await request(server()).get('/api/v1/dashboard/summary').set(bearer(u.token)).expect(200)).body.data;
      expect(s).toMatchObject({ points_balance: 60, total_kg_recovered: 2, total_containers_diverted: 142 });
      expect(s.recent_deliveries).toHaveLength(1);
      expect(s.recent_deliveries[0]).toMatchObject({
        station_name: 'Estación El Labrador', points_earned: 60, rain_bonus_applied: false, containers_diverted: 142,
        items: [{ material: 'ALUMINUM', units: 142, weight_kg: 2 }],
      });
      expect(s.next_goal).toMatchObject({ points_needed: 20, progress_pct: 75 });

      await setPoints(t.db, u.id, 100);
      const kobe = (await request(server()).get('/api/v1/rewards').set(bearer(u.token)).expect(200)).body.data[0];
      await request(server()).post('/api/v1/redemptions').set(bearer(u.token)).send({ reward_id: kobe.id }).expect(201);
      s = (await request(server()).get('/api/v1/dashboard/summary').set(bearer(u.token)).expect(200)).body.data;
      expect(s.points_balance).toBe(20);
      expect(s.quick_rewards).toEqual([]);
    });

    it('only lists the caller’s own deliveries', async () => {
      sky('CLEAR');
      const a = await newUser(0);
      const b = await newUser(0);
      await deliver(a.token).expect(201);
      const s = (await request(server()).get('/api/v1/dashboard/summary').set(bearer(b.token)).expect(200)).body.data;
      expect(s.recent_deliveries).toEqual([]);
    });
  });

  describe('GET /dashboard/pluvial-status', () => {
    it('documented shape for the user’s sector', async () => {
      sky('RAIN');
      const u = await newUser(0, 'Sector Yavirac · Quito');
      const res = await request(server()).get('/api/v1/dashboard/pluvial-status').set(bearer(u.token)).expect(200);
      expect(res.body.data).toMatchObject({
        sector: 'Sector Yavirac · Quito', zone: 'CENTRO', weather_condition: 'RAIN', weather_label: 'Lluvia',
        rain_bonus_active: true, multiplier: 1.1, source: 'mock:forced',
      });
      expect(typeof res.body.data.temperature_c).toBe('number');
      expect(res.body.data.message).toMatch(/\+10% de PUNTOS/);
      expect(new Date(res.body.data.updated_at).toString()).not.toBe('Invalid Date');
    });

    it('clear weather: bonus off, multiplier 1', async () => {
      sky('CLEAR');
      const u = await newUser(0, 'Cumbayá');
      const res = await request(server()).get('/api/v1/dashboard/pluvial-status').set(bearer(u.token)).expect(200);
      expect(res.body.data).toMatchObject({ zone: 'VALLES', weather_condition: 'CLEAR', rain_bonus_active: false, multiplier: 1 });
    });

    it('a user without sector falls back to CENTRO', async () => {
      sky('CLOUDY');
      const u = await newUser(0);
      const res = await request(server()).get('/api/v1/dashboard/pluvial-status').set(bearer(u.token)).expect(200);
      expect(res.body.data).toMatchObject({ sector: null, zone: 'CENTRO', rain_bonus_active: false });
    });

    it('the bonus shown is the bonus applied: rain → delivery +10%, flagged and visible in the summary', async () => {
      sky('STORM');
      const u = await newUser(0, 'Quitumbe');
      const status = (await request(server()).get('/api/v1/dashboard/pluvial-status').set(bearer(u.token)).expect(200)).body.data;
      expect(status).toMatchObject({ rain_bonus_active: true, multiplier: 1.1, zone: 'SUR' });

      const delivery = (await deliver(u.token).expect(201)).body.data;
      expect(delivery).toMatchObject({ base_points: 60, rain_bonus_points: 6, points_earned: 66, rain_bonus_applied: true, new_points_balance: 66 });
      const s = (await request(server()).get('/api/v1/dashboard/summary').set(bearer(u.token)).expect(200)).body.data;
      expect(s.recent_deliveries[0]).toMatchObject({ rain_bonus_applied: true, points_earned: 66 });

      sky('CLEAR');
      const calm = (await deliver(u.token).expect(201)).body.data;
      expect(calm).toMatchObject({ rain_bonus_applied: false, points_earned: 60 });
    });
  });
});
