import { createCache } from 'cache-manager';
import { eq } from 'drizzle-orm';
import { resetEnvCache } from '../../src/core/config/env.js';
import { CacheService } from '../../src/core/cache/cache.service.js';
import { adminAuditLog, materialRates, redemptions as redemptionsTable } from '../../src/core/database/schema/index.js';
import { UsersRepository } from '../../src/modules/auth/repositories/users.repository.js';
import { DeliveriesRepository } from '../../src/modules/recycling/repositories/deliveries.repository.js';
import { DeliveriesService } from '../../src/modules/recycling/services/deliveries.service.js';
import { issueSessionToken } from '../../src/modules/recycling/utils/session-token.js';
import { RedemptionsRepository } from '../../src/modules/redemptions/repositories/redemptions.repository.js';
import { RedemptionsService } from '../../src/modules/redemptions/services/redemptions.service.js';
import { SettingsService } from '../../src/modules/settings/services/settings.service.js';
import type { UpdatePointsSettingsInput } from '../../src/modules/settings/schemas/settings.schemas.js';
import { getEnv } from '../../src/core/config/env.js';
import { seedRewards, seedStations, setPoints } from '../helpers/fixtures.js';
import { createTestDb, uniqueEmail, type TestDb } from '../helpers/test-db.js';

describe('SettingsService (integration, real SQL)', () => {
  let db: TestDb;
  let close: () => Promise<void>;
  let settings: SettingsService;
  let admin: number;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    settings = new SettingsService(db);
    admin = (await new UsersRepository(db).create({ name: 'Admin', email: uniqueEmail('admin'), password: 'h' })).id;
  });
  afterAll(async () => close());

  const points = (over: Partial<UpdatePointsSettingsInput> = {}): UpdatePointsSettingsInput => ({
    rates: [
      { material: 'PET', points_per_kg: 12, unit_weight_kg: 0.025 },
      { material: 'ALUMINUM', points_per_kg: 30, unit_weight_kg: 0.014 },
      { material: 'CARDBOARD', points_per_kg: 4, unit_weight_kg: 0.1 },
    ],
    rain_bonus_multiplier: 1.1,
    redemption_ttl_days: 30,
    ...over,
  });
  const audit = async (entity: string) => (await db.select().from(adminAuditLog).where(eq(adminAuditLog.entity, entity))).length;

  it('the migration seeds the historic values', async () => {
    expect(await settings.getPointsSettings()).toEqual({
      rates: {
        PET: { pointsPerKg: 12, unitWeightKg: 0.025 },
        ALUMINUM: { pointsPerKg: 30, unitWeightKg: 0.014 },
        CARDBOARD: { pointsPerKg: 4, unitWeightKg: 0.1 },
      },
      rainBonusMultiplier: 1.1,
      redemptionTtlDays: 30,
    });
    const rules = await settings.getSectorRules();
    expect(rules.length).toBeGreaterThan(30);
    const positions = rules.map((r) => r.position);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect((await settings.resolveZone('Cumbayá')).zone).toBe('VALLES');
    expect((await settings.resolveZone('Sector Yavirac · Quito')).zone).toBe('CENTRO');
  });

  it('falls back to defaults when rows are missing', async () => {
    await db.delete(materialRates).where(eq(materialRates.material, 'CARDBOARD'));
    expect((await settings.getMaterialRates()).CARDBOARD).toEqual({ pointsPerKg: 4, unitWeightKg: 0.1 });
    await settings.updatePointsSettings(admin, points()); // la vuelve a crear
  });

  it('updates settings atomically and writes one audit row with before/after', async () => {
    const n = await audit('points_settings');
    const res = await settings.updatePointsSettings(admin, points({ rain_bonus_multiplier: 1.25, redemption_ttl_days: 45 }));
    expect(res).toMatchObject({ rainBonusMultiplier: 1.25, redemptionTtlDays: 45 });
    expect(await audit('points_settings')).toBe(n + 1);
    const [row] = (await db.select().from(adminAuditLog).where(eq(adminAuditLog.entity, 'points_settings'))).slice(-1);
    expect(row).toMatchObject({ adminId: admin, action: 'update', before: { rainBonusMultiplier: expect.any(Number) } });
    await settings.updatePointsSettings(admin, points());
  });

  it('the next delivery pays with the new rate; previous ones keep their points', async () => {
    const st = await seedStations(db);
    const users_ = new UsersRepository(db);
    const deliveries = new DeliveriesService(db, new DeliveriesRepository(db), { multiplierFor: async () => 1 } as never, settings);
    const items = [{ material: 'PET' as const, weight_kg: 1 }];
    const sessionToken = () => issueSessionToken(getEnv().AUTH_SECRET, 'ST-001');
    const user = await users_.create({ name: 'Ana', email: uniqueEmail(), password: 'h' });

    const before = await deliveries.create(user, { station_id: st['ST-001']!.id, qr_session_token: sessionToken(), items });
    await settings.updatePointsSettings(admin, points({ rates: points().rates.map((r) => (r.material === 'PET' ? { ...r, points_per_kg: 20, unit_weight_kg: 0.05 } : r)) }));
    const after = await deliveries.create(user, { station_id: st['ST-001']!.id, qr_session_token: sessionToken(), items });

    expect(before).toMatchObject({ basePoints: 12, containersDiverted: 40 });
    expect(after).toMatchObject({ basePoints: 20, containersDiverted: 20, newPointsBalance: 32 });
    await settings.updatePointsSettings(admin, points());
  });

  it('new redemptions expire according to the configured days', async () => {
    const rw = await seedRewards(db);
    const user = await new UsersRepository(db).create({ name: 'Luis', email: uniqueEmail(), password: 'h' });
    await setPoints(db, user.id, 1000);
    const redemptions = new RedemptionsService(db, new RedemptionsRepository(db), settings);
    await settings.updatePointsSettings(admin, points({ redemption_ttl_days: 7 }));
    const res = await redemptions.redeem(user, rw['Metro de Quito']!.id);
    const [row] = await db.select().from(redemptionsTable).where(eq(redemptionsTable.id, res.redemptionId));
    const days = (row!.expiresAt!.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(6.9);
    expect(days).toBeLessThan(7.1);
    await settings.updatePointsSettings(admin, points());
  });

  describe('sector rules', () => {
    it('create normalizes the keyword, appends at the end and audits; the match changes', async () => {
      expect((await settings.resolveZone('Pifo')).zone).toBe('CENTRO');
      const rule = await settings.createSectorRule(admin, { zone: 'VALLES', keyword: '  PIFO ' });
      expect(rule).toMatchObject({ zone: 'VALLES', keyword: 'pifo', enabled: true });
      expect(rule.position).toBeGreaterThan(330);
      expect(await settings.resolveZone('Pifo')).toMatchObject({ zone: 'VALLES', rule: { id: rule.id } });
      expect(await audit('sector_rule')).toBeGreaterThan(0);
    });

    it('rejects a keyword with no letters or digits', async () => {
      await expect(settings.createSectorRule(admin, { zone: 'SUR', keyword: '··' })).rejects.toThrow(/keyword/);
    });

    it('update re-zones, disables and 404s on a missing rule', async () => {
      const rule = await settings.createSectorRule(admin, { zone: 'NORTE', keyword: 'tabacundo' });
      expect((await settings.updateSectorRule(admin, rule.id, { zone: 'VALLES' })).zone).toBe('VALLES');
      await settings.updateSectorRule(admin, rule.id, { enabled: false });
      expect((await settings.resolveZone('Tabacundo')).rule).toBeNull();
      await expect(settings.updateSectorRule(admin, 999_999, { enabled: true })).rejects.toThrow(/not found/i);
    });

    it('delete removes the rule, audits it and 404s the second time', async () => {
      const rule = await settings.createSectorRule(admin, { zone: 'SUR', keyword: 'guajalo' });
      await settings.deleteSectorRule(admin, rule.id);
      expect((await settings.getSectorRules()).some((r) => r.id === rule.id)).toBe(false);
      await expect(settings.deleteSectorRule(admin, rule.id)).rejects.toThrow(/not found/i);
    });

    it('an explicit lower position takes priority over the seeded rules', async () => {
      await settings.createSectorRule(admin, { zone: 'SUR', keyword: 'quito norte sur', position: 1 });
      expect((await settings.resolveZone('Quito Norte Sur')).zone).toBe('SUR');
    });
  });
});

describe('SettingsService cache (integration)', () => {
  let db: TestDb;
  let close: () => Promise<void>;

  beforeAll(async () => {
    process.env.CACHE_ENABLED = 'true';
    resetEnvCache();
    ({ db, close } = await createTestDb());
  });
  afterAll(async () => {
    process.env.CACHE_ENABLED = 'false';
    resetEnvCache();
    await close();
  });

  it('serves reads from memory and every write invalidates them', async () => {
    const settings = new SettingsService(db, new CacheService(createCache() as never));
    const admin = (await new UsersRepository(db).create({ name: 'Admin', email: uniqueEmail('admin'), password: 'h' })).id;
    expect(await settings.getRainMultiplier()).toBe(1.1);
    // Cambio por fuera del servicio: la caché sigue sirviendo el valor viejo...
    await db.execute(`UPDATE app_settings SET value = '2'::jsonb WHERE key = 'rain_bonus_multiplier'` as never);
    expect(await settings.getRainMultiplier()).toBe(1.1);
    // ...hasta que una escritura del servicio la invalida.
    const rates = await settings.getMaterialRates();
    await settings.updatePointsSettings(admin, {
      rates: (['PET', 'ALUMINUM', 'CARDBOARD'] as const).map((m) => ({ material: m, points_per_kg: rates[m].pointsPerKg, unit_weight_kg: rates[m].unitWeightKg })),
      rain_bonus_multiplier: 1.3,
      redemption_ttl_days: 30,
    });
    expect(await settings.getRainMultiplier()).toBe(1.3);
  });
});
