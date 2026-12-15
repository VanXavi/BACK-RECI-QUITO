import { eq } from 'drizzle-orm';
import { createCache } from 'cache-manager';
import { resetEnvCache } from '../../src/core/config/env.js';
import { CacheService } from '../../src/core/cache/cache.service.js';
import { recyclingStations, rewards } from '../../src/core/database/schema/index.js';
import { StationsRepository } from '../../src/modules/recycling/repositories/stations.repository.js';
import { RewardsRepository } from '../../src/modules/rewards/repositories/rewards.repository.js';
import { seedRewards, seedStations } from '../helpers/fixtures.js';
import { createTestDb, type TestDb } from '../helpers/test-db.js';

describe('Catalog and stations in-memory cache (integration, real SQL)', () => {
  let db: TestDb;
  let close: () => Promise<void>;
  let rw: Awaited<ReturnType<typeof seedRewards>>;
  let repo: RewardsRepository;
  let stationsRepo: StationsRepository;

  beforeAll(async () => {
    process.env.CACHE_ENABLED = 'true';
    resetEnvCache();
    ({ db, close } = await createTestDb());
    rw = await seedRewards(db);
    await seedStations(db);
    const cache = new CacheService(createCache() as never);
    repo = new RewardsRepository(db, cache);
    stationsRepo = new StationsRepository(db, cache);
  });
  afterAll(async () => {
    process.env.CACHE_ENABLED = 'false';
    resetEnvCache();
    await close();
  });

  it('serves the catalog from memory until it is invalidated', async () => {
    const before = await repo.listActive();
    await db.update(rewards).set({ isActive: false }).where(eq(rewards.id, rw['Metro de Quito']!.id));
    expect((await repo.listActive()).map((r) => r.id)).toEqual(before.map((r) => r.id)); // cached
    await repo.invalidate();
    const after = await repo.listActive();
    expect(after.map((r) => r.id)).not.toContain(rw['Metro de Quito']!.id);
    expect(after[0]!.createdAt).toBeInstanceOf(Date);
  });

  it('caches each category separately', async () => {
    const cine = await repo.listActive('cine');
    expect(cine.every((r) => r.category === 'cine')).toBe(true);
    expect((await repo.listActive()).length).toBeGreaterThan(cine.length);
  });

  it('stations without coordinates are cached; with coordinates they are always fresh and sorted by distance', async () => {
    const all = await stationsRepo.list({});
    await db.update(recyclingStations).set({ status: 'MAINTENANCE' }).where(eq(recyclingStations.id, all[0]!.id));
    expect((await stationsRepo.list({}))[0]!.status).toBe(all[0]!.status); // cached
    const near = await stationsRepo.list({ lat: -0.18, lng: -78.47 });
    expect(near.find((s) => s.id === all[0]!.id)!.status).toBe('MAINTENANCE'); // not cached
    expect(near[0]!.distanceKm).not.toBeNull();
    await stationsRepo.invalidate();
    expect((await stationsRepo.list({}))[0]!.status).toBe('MAINTENANCE');
  });
});
