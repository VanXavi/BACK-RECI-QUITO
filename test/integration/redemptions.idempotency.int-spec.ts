import { SettingsService } from '../../src/modules/settings/services/settings.service.js';
import { UnprocessableEntityException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { idempotencyKeys, redemptions, users } from '../../src/core/database/schema/index.js';
import { UsersRepository, type UserRow } from '../../src/modules/auth/repositories/users.repository.js';
import { RedemptionsRepository } from '../../src/modules/redemptions/repositories/redemptions.repository.js';
import { RedemptionsService } from '../../src/modules/redemptions/services/redemptions.service.js';
import { seedRewards, setPoints } from '../helpers/fixtures.js';
import { createTestDb, uniqueEmail, type TestDb } from '../helpers/test-db.js';

describe('Redemptions: idempotency and expiry (integration, real SQL)', () => {
  let db: TestDb;
  let close: () => Promise<void>;
  let service: RedemptionsService;
  let rw: Awaited<ReturnType<typeof seedRewards>>;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    rw = await seedRewards(db);
    service = new RedemptionsService(db, new RedemptionsRepository(db), new SettingsService(db));
  });
  afterAll(async () => close());

  const userWith = async (points: number): Promise<UserRow> => {
    const u = await new UsersRepository(db).create({ name: 'Ana', email: uniqueEmail(), password: 'h' });
    await setPoints(db, u.id, points);
    return (await new UsersRepository(db).findById(u.id))!;
  };
  const balance = async (id: number) => (await db.select().from(users).where(eq(users.id, id)))[0]!.pointsBalance;
  const count = async (id: number) => (await db.select().from(redemptions).where(eq(redemptions.userId, id))).length;
  const metro = () => rw['Metro de Quito']!.id;

  it('same key and body: one charge, same response replayed', async () => {
    const user = await userWith(240);
    const first = await service.redeem(user, metro(), 'key-abcdef-01');
    const again = await service.redeem(user, metro(), 'key-abcdef-01');
    expect(again).toEqual(first);
    expect(await balance(user.id)).toBe(160);
    expect(await count(user.id)).toBe(1);
  });

  it('same key, different reward: 422 and nothing is charged', async () => {
    const user = await userWith(500);
    await service.redeem(user, metro(), 'key-abcdef-02');
    await expect(service.redeem(user, rw['Kobe Sushi & Rolls']!.id, 'key-abcdef-02')).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(await balance(user.id)).toBe(420);
    expect(await count(user.id)).toBe(1);
  });

  it('without a key every call is a new redemption (unchanged behaviour)', async () => {
    const user = await userWith(240);
    await service.redeem(user, metro());
    await service.redeem(user, metro());
    expect(await count(user.id)).toBe(2);
    expect(await balance(user.id)).toBe(80);
  });

  it('keys are scoped per user', async () => {
    const a = await userWith(100);
    const b = await userWith(100);
    const ra = await service.redeem(a, metro(), 'shared-key-0001');
    const rb = await service.redeem(b, metro(), 'shared-key-0001');
    expect(rb.redemptionId).not.toBe(ra.redemptionId);
    expect(await balance(b.id)).toBe(20);
  });

  it('a failed redemption does not consume the key (insufficient points, then retry after topping up)', async () => {
    const user = await userWith(10);
    await expect(service.redeem(user, metro(), 'key-abcdef-03')).rejects.toBeInstanceOf(UnprocessableEntityException);
    expect(await db.select().from(idempotencyKeys).where(eq(idempotencyKeys.userId, user.id))).toHaveLength(0);
    await setPoints(db, user.id, 100);
    const ok = await service.redeem(user, metro(), 'key-abcdef-03');
    expect(ok.pointsSpent).toBe(80);
  });

  it('concurrent retries with the same key produce a single redemption', async () => {
    const user = await userWith(240);
    const results = await Promise.all(Array.from({ length: 5 }, () => service.redeem(user, metro(), 'key-concurrent-1')));
    expect(new Set(results.map((r) => r.redemptionId)).size).toBe(1);
    expect(await count(user.id)).toBe(1);
    expect(await balance(user.id)).toBe(160);
  });

  it('a new redemption gets expires_at = now + REDEMPTION_TTL_DAYS (30 by default)', async () => {
    const user = await userWith(100);
    const res = await service.redeem(user, metro());
    const [row] = await db.select().from(redemptions).where(eq(redemptions.id, res.redemptionId));
    const days = (row!.expiresAt!.getTime() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(29.9);
    expect(days).toBeLessThan(30.1);
  });

  it('mark-used rejects a lapsed redemption even before the job flags it, with an explicit message', async () => {
    const user = await userWith(100);
    const res = await service.redeem(user, metro());
    await db.update(redemptions).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(redemptions.id, res.redemptionId));
    await expect(service.markUsed(user, res.redemptionId)).rejects.toThrow(/expired at/);
  });
});
