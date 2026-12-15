import { SettingsService } from '../../src/modules/settings/services/settings.service.js';
import { ConflictException, NotFoundException, UnprocessableEntityException } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { getEnv } from '../../src/core/config/env.js';
import { deliveries, deliveryItems, pointTransactions, users } from '../../src/core/database/schema/index.js';
import { UsersRepository } from '../../src/modules/auth/repositories/users.repository.js';
import type { PluvialBonusProvider } from '../../src/modules/recycling/providers/pluvial-bonus.provider.js';
import { DeliveriesRepository } from '../../src/modules/recycling/repositories/deliveries.repository.js';
import { DeliveriesService } from '../../src/modules/recycling/services/deliveries.service.js';
import { issueSessionToken } from '../../src/modules/recycling/utils/session-token.js';
import { seedStations } from '../helpers/fixtures.js';
import { createTestDb, uniqueEmail, type TestDb } from '../helpers/test-db.js';

describe('DeliveriesService (integration, real SQL)', () => {
  let db: TestDb;
  let close: () => Promise<void>;
  let service: DeliveriesService;
  let stations: Awaited<ReturnType<typeof seedStations>>;
  let multiplier = 1;
  const pluvial = { multiplierFor: async () => multiplier } as PluvialBonusProvider;
  const secret = () => getEnv().AUTH_SECRET;
  const token = (code = 'ST-001') => issueSessionToken(secret(), code);

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    stations = await seedStations(db);
    service = new DeliveriesService(db, new DeliveriesRepository(db), pluvial, new SettingsService(db));
  });
  afterAll(async () => close());
  beforeEach(() => { multiplier = 1; });

  const newUser = () => new UsersRepository(db).create({ name: 'Ana', email: uniqueEmail(), password: 'h', sector: 'CENTRO' });
  const freshUser = async (id: number) => (await db.select().from(users).where(eq(users.id, id)))[0]!;
  const body = (over: Record<string, unknown> = {}) => ({
    station_id: stations['ST-001']!.id,
    qr_session_token: token(),
    items: [{ material: 'PET' as const, weight_kg: 1 }, { material: 'ALUMINUM' as const, weight_kg: 0.5 }],
    ...over,
  });

  it('credits points, writes delivery + items + ledger and updates the user totals atomically', async () => {
    const user = await newUser();
    const res = await service.create(user, body());

    expect(res).toMatchObject({
      totalWeightKg: 1.5, containersDiverted: 75, basePoints: 27, pointsEarned: 27,
      rainBonusApplied: false, rainBonusPoints: 0, newPointsBalance: 27,
    });
    expect(res.items).toEqual([
      { material: 'PET', units: 40, weightKg: 1 },
      { material: 'ALUMINUM', units: 35, weightKg: 0.5 },
    ]);

    expect(await freshUser(user.id)).toMatchObject({ pointsBalance: 27, totalKgRecovered: '1.50', totalContainersDiverted: 75 });
    expect(await db.select().from(deliveryItems).where(eq(deliveryItems.deliveryId, res.deliveryId))).toHaveLength(2);
    const ledger = await db.select().from(pointTransactions).where(eq(pointTransactions.userId, user.id));
    expect(ledger).toMatchObject([{ type: 'EARN_DELIVERY', amount: 27, balanceAfter: 27, referenceType: 'delivery', referenceId: res.deliveryId }]);
  });

  it('accumulates across deliveries and keeps the ledger balance chain consistent', async () => {
    const user = await newUser();
    await service.create(user, body());
    const second = await service.create(user, body({ qr_session_token: token(), items: [{ material: 'ALUMINUM', weight_kg: 2 }] }));
    expect(second.newPointsBalance).toBe(27 + 60);
    expect(await freshUser(user.id)).toMatchObject({ pointsBalance: 87, totalKgRecovered: '3.50', totalContainersDiverted: 75 + 142 });
    const ledger = await db.select().from(pointTransactions).where(eq(pointTransactions.userId, user.id)).orderBy(pointTransactions.id);
    expect(ledger.map((l) => l.balanceAfter)).toEqual([27, 87]);
  });

  it('with rain bonus: extra EARN_RAIN_BONUS row, flagged delivery, final balance includes bonus', async () => {
    multiplier = 1.1;
    const user = await newUser();
    const res = await service.create(user, body({ items: [{ material: 'ALUMINUM', weight_kg: 2 }] }));
    expect(res).toMatchObject({ basePoints: 60, rainBonusPoints: 6, pointsEarned: 66, rainBonusApplied: true, newPointsBalance: 66 });
    const ledger = await db.select().from(pointTransactions).where(eq(pointTransactions.userId, user.id)).orderBy(pointTransactions.id);
    expect(ledger.map((l) => [l.type, l.amount, l.balanceAfter])).toEqual([
      ['EARN_DELIVERY', 60, 60],
      ['EARN_RAIN_BONUS', 6, 66],
    ]);
    expect((await db.select().from(deliveries).where(eq(deliveries.id, res.deliveryId)))[0]).toMatchObject({ rainBonusApplied: true, pointsEarned: 66 });
  });

  it('rejects a reused qr_session_token (409) without changing anything', async () => {
    const user = await newUser();
    const t = token();
    await service.create(user, body({ qr_session_token: t }));
    await expect(service.create(user, body({ qr_session_token: t }))).rejects.toBeInstanceOf(ConflictException);
    expect((await freshUser(user.id)).pointsBalance).toBe(27);
    expect(await db.select().from(deliveries).where(eq(deliveries.userId, user.id))).toHaveLength(1);
  });

  it('only one of many concurrent submissions of the same token wins; balance is credited once', async () => {
    const user = await newUser();
    const t = token();
    const results = await Promise.allSettled(Array.from({ length: 5 }, () => service.create(user, body({ qr_session_token: t }))));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((r) => r.status === 'rejected').every((r) => (r as PromiseRejectedResult).reason instanceof ConflictException)).toBe(true);
    expect((await freshUser(user.id)).pointsBalance).toBe(27);
  });

  it('concurrent deliveries with different tokens never lose an update', async () => {
    const user = await newUser();
    await Promise.all(Array.from({ length: 6 }, () => service.create(user, body())));
    expect(await freshUser(user.id)).toMatchObject({ pointsBalance: 27 * 6, totalContainersDiverted: 75 * 6, totalKgRecovered: '9.00' });
    const ledger = await db.select().from(pointTransactions).where(eq(pointTransactions.userId, user.id)).orderBy(pointTransactions.id);
    expect(ledger.map((l) => l.balanceAfter)).toEqual([27, 54, 81, 108, 135, 162]);
  });

  it('validates the token: forged, other station, malformed', async () => {
    const user = await newUser();
    const unprocessable = (p: Promise<unknown>) => expect(p).rejects.toBeInstanceOf(UnprocessableEntityException);
    await unprocessable(service.create(user, body({ qr_session_token: issueSessionToken('another-secret-another-secret-12345', 'ST-001') })));
    await unprocessable(service.create(user, body({ qr_session_token: token('ST-003') })));
    await unprocessable(service.create(user, body({ qr_session_token: 'not-a-real-token' })));
    expect((await freshUser(user.id)).pointsBalance).toBe(0);
  });

  it('station rules: unknown 404, MAINTENANCE/FULL 409, unaccepted material 422', async () => {
    const user = await newUser();
    await expect(service.create(user, body({ station_id: 9999 }))).rejects.toBeInstanceOf(NotFoundException);
    for (const code of ['ST-099', 'ST-098']) {
      await expect(service.create(user, body({ station_id: stations[code]!.id, qr_session_token: token(code) }))).rejects.toBeInstanceOf(ConflictException);
    }
    await expect(
      service.create(user, body({ station_id: stations['ST-097']!.id, qr_session_token: token('ST-097') })),
    ).rejects.toThrow(/does not accept: ALUMINUM/);
    expect(await db.select().from(deliveries).where(eq(deliveries.userId, user.id))).toHaveLength(0);
  });

  it('rolls back everything if a step fails mid-transaction', async () => {
    const user = await newUser();
    const bind = <T extends object>(target: T, prop: string | symbol) => {
      const value = Reflect.get(target, prop, target);
      return typeof value === 'function' ? value.bind(target) : value;
    };
    // Fail on the ledger insert: the delivery row inserted before it must disappear.
    const failingDb = new Proxy(db, {
      get(target, prop) {
        if (prop !== 'transaction') return bind(target, prop);
        return (fn: (tx: unknown) => Promise<unknown>) =>
          target.transaction((tx) =>
            fn(new Proxy(tx, {
              get(t, p) {
                if (p !== 'insert') return bind(t, p);
                return (table: unknown) => {
                  if (table === pointTransactions) throw new Error('boom');
                  return t.insert(table as never);
                };
              },
            })),
          );
      },
    });
    const failing = new DeliveriesService(failingDb, new DeliveriesRepository(db), pluvial, new SettingsService(db));
    await expect(failing.create(user, body())).rejects.toThrow('boom');
    expect(await db.select().from(deliveries).where(eq(deliveries.userId, user.id))).toHaveLength(0);
    expect(await freshUser(user.id)).toMatchObject({ pointsBalance: 0, totalContainersDiverted: 0 });
  });

  describe('history', () => {
    it('paginates newest first and filters by material', async () => {
      const user = await newUser();
      await service.create(user, body({ items: [{ material: 'PET', weight_kg: 1 }] }));
      await service.create(user, body({ items: [{ material: 'ALUMINUM', weight_kg: 1 }] }));
      await service.create(user, body({ items: [{ material: 'PET', weight_kg: 2 }, { material: 'CARDBOARD', weight_kg: 1 }] }));
      const other = await newUser();
      await service.create(other, body());

      const page1 = await service.list(user, { page: 1, per_page: 2 });
      expect(page1.pagination).toEqual({ page: 1, perPage: 2, total: 3, totalPages: 2 });
      expect(page1.items).toHaveLength(2);
      expect(page1.items[0]!.totalWeightKg).toBe(3); // la última creada
      expect(page1.items[0]!.items.map((i) => i.material)).toEqual(['PET', 'CARDBOARD']);
      expect(page1.items[0]).toMatchObject({ stationName: 'Estación El Labrador', stationCode: 'ST-001' });
      expect((await service.list(user, { page: 2, per_page: 2 })).items).toHaveLength(1);

      const pet = await service.list(user, { page: 1, per_page: 10, material: 'PET' });
      expect(pet.pagination.total).toBe(2);
      expect((await service.list(user, { page: 1, per_page: 10, material: 'CARDBOARD' })).pagination.total).toBe(1);
      expect((await service.list(user, { page: 9, per_page: 10 })).items).toEqual([]);
    });

    it('is empty for a user without deliveries', async () => {
      expect(await service.list(await newUser(), { page: 1, per_page: 10 })).toMatchObject({ items: [], pagination: { total: 0, totalPages: 1 } });
    });
  });
});
