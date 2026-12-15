import { StationsRepository } from '../../src/modules/recycling/repositories/stations.repository.js';
import { haversineKm } from '../../src/modules/recycling/utils/delivery-rules.js';
import { seedStations } from '../helpers/fixtures.js';
import { createTestDb, type TestDb } from '../helpers/test-db.js';

describe('StationsRepository (integration, real SQL)', () => {
  let db: TestDb;
  let close: () => Promise<void>;
  let repo: StationsRepository;
  let stations: Awaited<ReturnType<typeof seedStations>>;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    stations = await seedStations(db);
    repo = new StationsRepository(db);
  });
  afterAll(async () => close());

  it('lists everything by id without distance when no coordinates are given', async () => {
    const rows = await repo.list({});
    expect(rows).toHaveLength(7);
    const ids = rows.map((r) => r.id);
    expect(ids).toEqual(ids.toSorted((a, b) => a - b));
    expect(rows.every((r) => r.distanceKm === null)).toBe(true);
  });

  it('filters by zone', async () => {
    expect((await repo.list({ zone: 'NORTE' })).map((r) => r.code)).toEqual(['ST-001', 'ST-003']);
    expect(await repo.list({ zone: 'CENTRO' })).toHaveLength(1);
  });

  it('orders by Haversine distance from the user and matches the JS formula', async () => {
    const [lat, lng] = [-0.1807, -78.4678]; // Quito norte, cerca de La Carolina
    const rows = await repo.list({ lat, lng });
    expect(rows[0]!.code).toBe('ST-003');
    const distances = rows.map((r) => r.distanceKm!);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
    for (const r of rows) {
      expect(r.distanceKm).toBeCloseTo(haversineKm(lat, lng, Number(r.latitude), Number(r.longitude)), 1);
    }
  });

  it('combines zone filter and distance', async () => {
    const rows = await repo.list({ zone: 'NORTE', lat: -0.15892, lng: -78.48561 });
    expect(rows.map((r) => r.code)).toEqual(['ST-001', 'ST-003']);
    expect(rows[0]!.distanceKm).toBe(0);
  });

  it('filters by status', async () => {
    expect((await repo.list({ status: 'MAINTENANCE' })).map((r) => r.code)).toEqual(['ST-099']);
    expect((await repo.list({ status: 'FULL' })).map((r) => r.code)).toEqual(['ST-098']);
    expect((await repo.list({ status: 'ONLINE', zone: 'SUR' })).map((r) => r.code)).toEqual(['ST-012']);
  });

  it('limits by radius, keeping distance order', async () => {
    const [lat, lng] = [-0.1807, -78.4678];
    const all = await repo.list({ lat, lng });
    const radiusKm = 5;
    const rows = await repo.list({ lat, lng, radiusKm });
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThan(all.length);
    expect(rows.every((r) => r.distanceKm! <= radiusKm)).toBe(true);
    expect(rows.map((r) => r.code)).toEqual(all.filter((r) => r.distanceKm! <= radiusKm).map((r) => r.code));
    expect(rows[0]!.code).toBe('ST-003');
    expect(await repo.list({ zone: 'SUR', lat, lng, radiusKm })).toEqual([]);
  });

  it('finds by id or null', async () => {
    expect((await repo.findById(stations['ST-012']!.id))?.name).toBe('Terminal Quitumbe');
    expect(await repo.findById(9999)).toBeNull();
  });
});
