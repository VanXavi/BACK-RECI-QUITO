import { SettingsService } from '../../src/modules/settings/services/settings.service.js';
import type { AuthenticationStorage, RefreshTokenRecord } from '@nestjs/authentication';
import { eq } from 'drizzle-orm';
import { idempotencyKeys, redemptions, refreshTokens, revokedRefreshFamilies } from '../../src/core/database/schema/index.js';
import { UsersRepository } from '../../src/modules/auth/repositories/users.repository.js';
import { DrizzleRefreshTokenStore } from '../../src/modules/auth/stores/drizzle-refresh-token.store.js';
import { MaintenanceService } from '../../src/modules/maintenance/services/maintenance.service.js';
import { RedemptionsRepository } from '../../src/modules/redemptions/repositories/redemptions.repository.js';
import { RedemptionsService } from '../../src/modules/redemptions/services/redemptions.service.js';
import { seedRewards, setPoints } from '../helpers/fixtures.js';
import { createTestDb, uniqueEmail, type TestDb } from '../helpers/test-db.js';

describe('MaintenanceService (integration, real SQL)', () => {
  let db: TestDb;
  let close: () => Promise<void>;
  let service: MaintenanceService;
  let store: DrizzleRefreshTokenStore;
  let redemptionsService: RedemptionsService;
  let rw: Awaited<ReturnType<typeof seedRewards>>;
  let userId: number;
  let seq = 0;
  const MIN = 60_000;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    rw = await seedRewards(db);
    service = new MaintenanceService(db);
    store = new DrizzleRefreshTokenStore(db, { registerSource: vi.fn() } as unknown as AuthenticationStorage);
    redemptionsService = new RedemptionsService(db, new RedemptionsRepository(db), new SettingsService(db));
    const user = await new UsersRepository(db).create({ name: 'U', email: uniqueEmail(), password: 'h' });
    userId = user.id;
    await setPoints(db, userId, 100_000);
  });
  afterAll(async () => close());

  const token = (familyExpiresInMs: number, family = `fam-${++seq}`): RefreshTokenRecord => {
    const now = Date.now();
    return {
      id: `tok-${++seq}`, familyId: family, userId: String(userId), createdAt: new Date(now - 10 * MIN),
      expiresAt: new Date(now + familyExpiresInMs), familyExpiresAt: new Date(now + familyExpiresInMs),
    };
  };
  const tokenIds = async () => (await db.select({ id: refreshTokens.id }).from(refreshTokens)).map((r) => r.id);

  describe('purgeExpiredTokens', () => {
    it('deletes tokens whose family expired and keeps live ones', async () => {
      const dead = token(-MIN);
      const alive = token(+60 * MIN);
      await store.saveRefreshToken(dead);
      await store.saveRefreshToken(alive);
      const res = await service.purgeExpiredTokens();
      expect(res.tokens).toBeGreaterThanOrEqual(1);
      const ids = await tokenIds();
      expect(ids).not.toContain(dead.id);
      expect(ids).toContain(alive.id);
    });

    it('keeps the revocation record while the family still has tokens (reuse detection stays intact)', async () => {
      const t = token(+60 * MIN, 'fam-revoked-live');
      await store.saveRefreshToken(t);
      await store.revokeRefreshTokenFamily('fam-revoked-live');
      await service.purgeExpiredTokens();
      expect(await store.isRefreshTokenFamilyRevoked('fam-revoked-live')).toBe(true);
      expect(await store.getRefreshToken(t.id)).toBeDefined();
    });

    it('drops revocation records once their tokens are gone, in the same run', async () => {
      const t = token(-MIN, 'fam-revoked-dead');
      await store.saveRefreshToken(t);
      await store.revokeRefreshTokenFamily('fam-revoked-dead');
      const res = await service.purgeExpiredTokens();
      expect(res.families).toBeGreaterThanOrEqual(1);
      expect(await db.select().from(revokedRefreshFamilies).where(eq(revokedRefreshFamilies.familyId, 'fam-revoked-dead'))).toHaveLength(0);
    });

    it('is idempotent', async () => {
      await service.purgeExpiredTokens();
      expect(await service.purgeExpiredTokens()).toEqual({ tokens: 0, families: 0 });
    });
  });

  describe('expireRedemptions', () => {
    const redeem = async () => (await redemptionsService.redeem((await new UsersRepository(db).findById(userId))!, rw['Metro de Quito']!.id)).redemptionId;
    const setExpiry = (id: number, at: Date | null) => db.update(redemptions).set({ expiresAt: at }).where(eq(redemptions.id, id));
    const statusOf = async (id: number) => (await db.select().from(redemptions).where(eq(redemptions.id, id)))[0]!.status;

    it('only flips ACTIVE redemptions that are past expires_at', async () => {
      const lapsed = await redeem();
      const fresh = await redeem();
      const noExpiry = await redeem();
      const used = await redeem();
      await setExpiry(lapsed, new Date(Date.now() - MIN));
      await setExpiry(noExpiry, null);
      await db.update(redemptions).set({ status: 'USED', usedAt: new Date(), expiresAt: new Date(Date.now() - MIN) }).where(eq(redemptions.id, used));

      expect(await service.expireRedemptions()).toBe(1);
      expect(await statusOf(lapsed)).toBe('EXPIRED');
      expect(await statusOf(fresh)).toBe('ACTIVE');
      expect(await statusOf(noExpiry)).toBe('ACTIVE');
      expect(await statusOf(used)).toBe('USED');
      expect(await service.expireRedemptions()).toBe(0);
    });

    it('does not refund points', async () => {
      const id = await redeem();
      const before = (await new UsersRepository(db).findById(userId))!.pointsBalance;
      await setExpiry(id, new Date(Date.now() - MIN));
      await service.expireRedemptions();
      expect((await new UsersRepository(db).findById(userId))!.pointsBalance).toBe(before);
    });
  });

  describe('purgeIdempotencyKeys', () => {
    it('removes keys older than 24h only', async () => {
      const base = { userId, requestHash: 'h', statusCode: 201, response: {} };
      await db.insert(idempotencyKeys).values([
        { ...base, key: 'old-key-0001', createdAt: new Date(Date.now() - 25 * 3600_000) },
        { ...base, key: 'new-key-0001', createdAt: new Date(Date.now() - 23 * 3600_000) },
      ]);
      expect(await service.purgeIdempotencyKeys()).toBe(1);
      const left = (await db.select().from(idempotencyKeys)).map((k) => k.key);
      expect(left).toContain('new-key-0001');
      expect(left).not.toContain('old-key-0001');
    });
  });
});
