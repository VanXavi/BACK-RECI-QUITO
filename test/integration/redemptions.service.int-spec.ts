import { SettingsService } from '../../src/modules/settings/services/settings.service.js';
import { ConflictException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { getEnv } from '../../src/core/config/env.js';
import { pointTransactions, redemptions, users } from '../../src/core/database/schema/index.js';
import { UsersRepository, type UserRow } from '../../src/modules/auth/repositories/users.repository.js';
import { RedemptionsRepository } from '../../src/modules/redemptions/repositories/redemptions.repository.js';
import { RedemptionsService } from '../../src/modules/redemptions/services/redemptions.service.js';
import { verifyQrPayload } from '../../src/modules/redemptions/utils/codes.js';
import { seedRewards, setPoints } from '../helpers/fixtures.js';
import { createTestDb, uniqueEmail, type TestDb } from '../helpers/test-db.js';

describe('RedemptionsService (integration, real SQL)', () => {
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
  const ledger = (id: number) => db.select().from(pointTransactions).where(eq(pointTransactions.userId, id)).orderBy(pointTransactions.id);
  const rows = (id: number) => db.select().from(redemptions).where(eq(redemptions.userId, id)).orderBy(redemptions.id);

  describe('redeem', () => {
    it('QR ticket: signed payload, no coupon, points spent, ledger entry', async () => {
      const user = await userWith(240);
      const res = await service.redeem(user, rw['Metro de Quito']!.id);

      expect(res).toMatchObject({
        redemptionType: 'QR_TICKET', couponCode: null, status: 'ACTIVE', pointsSpent: 80, newPointsBalance: 160,
        rewardTitle: '1 Viaje en el Metro de Quito',
      });
      expect(verifyQrPayload(getEnv().AUTH_SECRET, res.qrPayload!)).toEqual({ redemptionId: res.redemptionId, uniqueUuid: res.uniqueUuid });

      const [row] = await rows(user.id);
      expect(row).toMatchObject({ status: 'ACTIVE', pointsSpent: 80, couponCode: null, qrPayload: res.qrPayload });
      expect(row!.qrSignature).toMatch(/^[0-9a-f]{64}$/);
      expect(res.qrPayload!.endsWith(row!.qrSignature.slice(0, 12))).toBe(true);
      expect(await balance(user.id)).toBe(160);
      expect(await ledger(user.id)).toMatchObject([
        { type: 'SPEND_REDEMPTION', amount: -80, balanceAfter: 160, referenceType: 'redemption', referenceId: res.redemptionId },
      ]);
    });

    it('coupon: 10-char code, no QR payload', async () => {
      const user = await userWith(150);
      const res = await service.redeem(user, rw['Kobe Sushi & Rolls']!.id);
      expect(res).toMatchObject({ redemptionType: 'COUPON_CODE', qrPayload: null, pointsSpent: 150, newPointsBalance: 0 });
      expect(res.couponCode).toMatch(/^[A-HJ-NP-Z2-9]{10}$/);
      expect((await rows(user.id))[0]!.qrSignature).toMatch(/^[0-9a-f]{64}$/);
    });

    it('same reward N times gives N independent rows with distinct uuids and codes', async () => {
      const user = await userWith(900);
      const results = [];
      for (let i = 0; i < 3; i++) results.push(await service.redeem(user, rw['KFC Ecuador']!.id));
      expect(new Set(results.map((r) => r.uniqueUuid)).size).toBe(3);
      expect(new Set(results.map((r) => r.couponCode)).size).toBe(3);
      expect(await rows(user.id)).toHaveLength(3);
      expect(await balance(user.id)).toBe(0);
      expect((await ledger(user.id)).map((l) => l.balanceAfter)).toEqual([600, 300, 0]);
    });

    it('spends exactly the balance, then refuses (no negative balance)', async () => {
      const user = await userWith(80);
      await service.redeem(user, rw['Metro de Quito']!.id);
      await expect(service.redeem(user, rw['Metro de Quito']!.id)).rejects.toBeInstanceOf(UnprocessableEntityException);
      expect(await balance(user.id)).toBe(0);
    });

    it('insufficient points: 422, nothing is written', async () => {
      const user = await userWith(79);
      await expect(service.redeem(user, rw['Metro de Quito']!.id)).rejects.toThrow(/Insufficient points: you have 79 and this reward costs 80/);
      expect(await rows(user.id)).toHaveLength(0);
      expect(await ledger(user.id)).toHaveLength(0);
      expect(await balance(user.id)).toBe(79);
    });

    it('unknown and inactive rewards are 404', async () => {
      const user = await userWith(1000);
      await expect(service.redeem(user, 9999)).rejects.toBeInstanceOf(NotFoundException);
      await expect(service.redeem(user, rw['Retirada']!.id)).rejects.toBeInstanceOf(NotFoundException);
      expect(await balance(user.id)).toBe(1000);
    });

    it('double tap: 5 simultaneous redemptions with balance for 2 → exactly 2 succeed, never negative', async () => {
      const user = await userWith(160);
      const results = await Promise.allSettled(Array.from({ length: 5 }, () => service.redeem(user, rw['Metro de Quito']!.id)));
      const ok = results.filter((r): r is PromiseFulfilledResult<Awaited<ReturnType<typeof service.redeem>>> => r.status === 'fulfilled');
      expect(ok).toHaveLength(2);
      expect(results.filter((r) => r.status === 'rejected').every((r) => (r as PromiseRejectedResult).reason instanceof UnprocessableEntityException)).toBe(true);
      expect(new Set(ok.map((r) => r.value.uniqueUuid)).size).toBe(2);
      expect(new Set(ok.map((r) => r.value.qrPayload)).size).toBe(2);
      expect(await balance(user.id)).toBe(0);
      expect((await ledger(user.id)).map((l) => l.balanceAfter)).toEqual([80, 0]);
    });

    it('concurrent coupon redemptions by several users never share a code', async () => {
      const people = await Promise.all(Array.from({ length: 6 }, () => userWith(150)));
      const res = await Promise.all(people.map((u) => service.redeem(u, rw['Kobe Sushi & Rolls']!.id)));
      expect(new Set(res.map((r) => r.couponCode)).size).toBe(6);
    });

    it('rolls back the redemption if the ledger insert fails', async () => {
      const user = await userWith(500);
      const bind = (t: object, p: string | symbol) => {
        const v = Reflect.get(t, p, t);
        return typeof v === 'function' ? v.bind(t) : v;
      };
      const failingDb = new Proxy(db, {
        get(target, prop) {
          if (prop !== 'transaction') return bind(target, prop);
          return (fn: (tx: unknown) => Promise<unknown>) =>
            target.transaction((tx) => fn(new Proxy(tx, {
              get(t, p) {
                if (p !== 'insert') return bind(t, p);
                return (table: unknown) => {
                  if (table === pointTransactions) throw new Error('boom');
                  return t.insert(table as never);
                };
              },
            })));
        },
      });
      const failing = new RedemptionsService(failingDb, new RedemptionsRepository(db), new SettingsService(db));
      await expect(failing.redeem(user, rw['Metro de Quito']!.id)).rejects.toThrow('boom');
      expect(await rows(user.id)).toHaveLength(0);
      expect(await balance(user.id)).toBe(500);
    });
  });

  describe('list / get', () => {
    it('lists newest first with filters and exposes only own redemptions', async () => {
      const user = await userWith(1000);
      const stranger = await userWith(1000);
      const metro = await service.redeem(user, rw['Metro de Quito']!.id);
      const kobe = await service.redeem(user, rw['Kobe Sushi & Rolls']!.id);
      await service.redeem(stranger, rw['Metro de Quito']!.id);
      await service.markUsed(user, metro.redemptionId);

      const all = await service.list(user, {});
      expect(all.map((r) => r.id)).toEqual([kobe.redemptionId, metro.redemptionId]);
      expect(all[0]).toMatchObject({ couponCode: kobe.couponCode, reward: { brand: 'Kobe Sushi & Rolls', redemptionType: 'COUPON_CODE' } });
      expect((await service.list(user, { status: 'ACTIVE' })).map((r) => r.id)).toEqual([kobe.redemptionId]);
      expect((await service.list(user, { status: 'USED' })).map((r) => r.id)).toEqual([metro.redemptionId]);
      expect(await service.list(user, { status: 'EXPIRED' })).toEqual([]);
      expect((await service.list(user, { reward_id: rw['Metro de Quito']!.id })).map((r) => r.id)).toEqual([metro.redemptionId]);
    });

    it('get returns own, 404 for foreign or missing', async () => {
      const owner = await userWith(100);
      const other = await userWith(100);
      const r = await service.redeem(owner, rw['Metro de Quito']!.id);
      expect(await service.get(owner, r.redemptionId)).toMatchObject({ id: r.redemptionId, status: 'ACTIVE' });
      await expect(service.get(other, r.redemptionId)).rejects.toBeInstanceOf(NotFoundException);
      await expect(service.get(owner, 99999)).rejects.toBeInstanceOf(NotFoundException);
    });
  });

  describe('markUsed', () => {
    it('consumes once; reuse is 409 and keeps the first used_at', async () => {
      const user = await userWith(100);
      const r = await service.redeem(user, rw['Metro de Quito']!.id);
      const used = await service.markUsed(user, r.redemptionId);
      expect(used).toMatchObject({ status: 'USED' });
      expect(used.usedAt).toBeInstanceOf(Date);
      await expect(service.markUsed(user, r.redemptionId)).rejects.toThrow(/already used/);
      await expect(service.markUsed(user, r.redemptionId)).rejects.toBeInstanceOf(ConflictException);
      expect((await rows(user.id))[0]!.usedAt!.getTime()).toBe(used.usedAt!.getTime());
    });

    it('simultaneous scans: exactly one wins, the rest get 409', async () => {
      const user = await userWith(100);
      const r = await service.redeem(user, rw['Metro de Quito']!.id);
      const results = await Promise.allSettled(Array.from({ length: 6 }, () => service.markUsed({ validator: true }, r.redemptionId)));
      expect(results.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
      expect(results.filter((x) => x.status === 'rejected').every((x) => (x as PromiseRejectedResult).reason instanceof ConflictException)).toBe(true);
    });

    it('owner cannot mark someone else’s (404); validator can mark anyone’s; unknown is 404', async () => {
      const owner = await userWith(100);
      const other = await userWith(100);
      const r = await service.redeem(owner, rw['Metro de Quito']!.id);
      await expect(service.markUsed(other, r.redemptionId)).rejects.toBeInstanceOf(NotFoundException);
      expect((await rows(owner.id))[0]!.status).toBe('ACTIVE');
      expect(await service.markUsed({ validator: true }, r.redemptionId)).toMatchObject({ status: 'USED' });
      await expect(service.markUsed({ validator: true }, 99999)).rejects.toBeInstanceOf(NotFoundException);
    });

    it('expired redemptions cannot be consumed (409)', async () => {
      const user = await userWith(100);
      const r = await service.redeem(user, rw['Metro de Quito']!.id);
      await db.update(redemptions).set({ expiresAt: new Date(Date.now() - 1000) }).where(eq(redemptions.id, r.redemptionId));
      await expect(service.markUsed(user, r.redemptionId)).rejects.toBeInstanceOf(ConflictException);
      expect((await rows(user.id))[0]!.status).toBe('ACTIVE');
    });
  });
});
