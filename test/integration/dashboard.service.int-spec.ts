import { SettingsService } from '../../src/modules/settings/services/settings.service.js';
import { UsersRepository, type UserRow } from '../../src/modules/auth/repositories/users.repository.js';
import { DashboardService } from '../../src/modules/dashboard/services/dashboard.service.js';
import { DeliveriesRepository } from '../../src/modules/recycling/repositories/deliveries.repository.js';
import { DeliveriesService } from '../../src/modules/recycling/services/deliveries.service.js';
import { WeatherPluvialBonusProvider } from '../../src/modules/recycling/providers/pluvial-bonus.provider.js';
import { issueSessionToken } from '../../src/modules/recycling/utils/session-token.js';
import { RewardsRepository } from '../../src/modules/rewards/repositories/rewards.repository.js';
import { MockWeatherProvider } from '../../src/modules/weather/providers/mock-weather.provider.js';
import { WeatherService } from '../../src/modules/weather/services/weather.service.js';
import { seedRewards, seedStations, setPoints } from '../helpers/fixtures.js';
import { createTestDb, uniqueEmail, type TestDb } from '../helpers/test-db.js';
import { resetEnvCache } from '../../src/core/config/env.js';

describe('DashboardService + weather bonus (integration, real SQL)', () => {
  let db: TestDb;
  let close: () => Promise<void>;
  let dashboard: DashboardService;
  let deliveries: DeliveriesService;
  let stations: Awaited<ReturnType<typeof seedStations>>;
  let weather: WeatherService;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    stations = await seedStations(db);
    await seedRewards(db);
    weather = new WeatherService(new MockWeatherProvider(), new SettingsService(db));
    const deliveriesRepo = new DeliveriesRepository(db);
    dashboard = new DashboardService(new RewardsRepository(db), deliveriesRepo, weather);
    deliveries = new DeliveriesService(db, deliveriesRepo, new WeatherPluvialBonusProvider(weather), new SettingsService(db));
  });
  afterAll(async () => { delete process.env.WEATHER_MOCK_CONDITION; resetEnvCache(); await close(); });

  const userWith = async (points: number, sector = 'Sector Yavirac · Quito'): Promise<UserRow> => {
    const repo = new UsersRepository(db);
    const u = await repo.create({ name: 'Ana', email: uniqueEmail(), password: 'h', sector });
    await setPoints(db, u.id, points);
    return (await repo.findById(u.id))!;
  };
  const deliver = (user: UserRow) =>
    deliveries.create(user, {
      station_id: stations['ST-001']!.id,
      qr_session_token: issueSessionToken(process.env.AUTH_SECRET!, 'ST-001'),
      items: [{ material: 'ALUMINUM', weight_kg: 2 }],
    });
  const sky = (c: string) => { process.env.WEATHER_MOCK_CONDITION = c; resetEnvCache(); };

  it('brand-new user: zero stats, goal is the cheapest reward, nothing to redeem yet', async () => {
    const s = await dashboard.summary(await userWith(0));
    expect(s).toMatchObject({
      pointsBalance: 0, totalKgRecovered: 0, totalContainersDiverted: 0, level: { name: 'Semilla' },
      quickRewards: [], recentDeliveries: [], nextGoal: { reward: { brand: 'Metro de Quito' }, pointsNeeded: 80, progressPct: 0 },
    });
  });

  it('with 240 PUNTOS: three quick rewards (cheapest first), goal is KFC at 80%', async () => {
    const s = await dashboard.summary(await userWith(240));
    expect(s.quickRewards.map((r) => r.brand)).toEqual(['Metro de Quito', 'Kobe Sushi & Rolls', 'Multicines']);
    expect(s.nextGoal).toMatchObject({ reward: { brand: 'KFC Ecuador' }, pointsNeeded: 60, progressPct: 80 });
  });

  it('inactive rewards never appear; a rich user has no goal', async () => {
    const s = await dashboard.summary(await userWith(10_000));
    expect(s.nextGoal).toBeNull();
    expect(s.quickRewards).toHaveLength(4);
    expect(s.quickRewards.map((r) => r.brand)).not.toContain('Retirada');
  });

  it('reflects real deliveries: totals, latest five newest first, own only', async () => {
    sky('CLEAR');
    const user = await userWith(0);
    const other = await userWith(0);
    for (let i = 0; i < 6; i++) await deliver(user);
    await deliver(other);

    const fresh = (await new UsersRepository(db).findById(user.id))!;
    const s = await dashboard.summary(fresh);
    expect(s).toMatchObject({ pointsBalance: 360, totalKgRecovered: 12, totalContainersDiverted: 6 * 142 });
    expect(s.recentDeliveries).toHaveLength(5);
    const ids = s.recentDeliveries.map((d) => d.id);
    expect(ids).toEqual([...ids].sort((a, b) => b - a));
    expect(s.recentDeliveries[0]).toMatchObject({ stationName: 'Estación El Labrador', pointsEarned: 60, rainBonusApplied: false });
    expect(s.recentDeliveries[0]!.items).toEqual([{ material: 'ALUMINUM', units: 142, weightKg: 2 }]);
    // 360 PUNTOS cubren todo el catálogo activo: sin meta pendiente y las 4 recompensas al alcance
    expect(s.nextGoal).toBeNull();
    expect(s.quickRewards.map((r) => r.brand)).toEqual(['Metro de Quito', 'Kobe Sushi & Rolls', 'Multicines', 'KFC Ecuador']);
  });

  describe('rain bonus follows the sector weather', () => {
    it('rain in the sector → delivery gets +10% and is flagged', async () => {
      sky('RAIN');
      const user = await userWith(0, 'Quitumbe');
      const res = await deliver(user);
      expect(res).toMatchObject({ basePoints: 60, rainBonusPoints: 6, pointsEarned: 66, rainBonusApplied: true });
      const s = await dashboard.summary((await new UsersRepository(db).findById(user.id))!);
      expect(s.recentDeliveries[0]).toMatchObject({ rainBonusApplied: true, pointsEarned: 66 });
      expect(await dashboard.pluvialStatus(user)).toMatchObject({ rainBonusActive: true, multiplier: 1.1, zone: 'SUR', weatherCondition: 'RAIN' });
    });

    it('clear skies → no bonus, and the pluvial status agrees with what deliveries do', async () => {
      sky('CLEAR');
      const user = await userWith(0);
      const res = await deliver(user);
      expect(res).toMatchObject({ rainBonusApplied: false, rainBonusPoints: 0, pointsEarned: 60 });
      expect(await dashboard.pluvialStatus(user)).toMatchObject({ rainBonusActive: false, multiplier: 1 });
    });
  });
});
