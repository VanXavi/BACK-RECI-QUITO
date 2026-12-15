import { SettingsService } from '../../src/modules/settings/services/settings.service.js';
import { NotFoundException } from '@nestjs/common';
import { UsersRepository, type UserRow } from '../../src/modules/auth/repositories/users.repository.js';
import { RedemptionsRepository } from '../../src/modules/redemptions/repositories/redemptions.repository.js';
import { RedemptionsService } from '../../src/modules/redemptions/services/redemptions.service.js';
import { RewardsRepository } from '../../src/modules/rewards/repositories/rewards.repository.js';
import { RewardsService } from '../../src/modules/rewards/services/rewards.service.js';
import { seedRewards, setPoints } from '../helpers/fixtures.js';
import { createTestDb, uniqueEmail, type TestDb } from '../helpers/test-db.js';

describe('RewardsService (integration, real SQL)', () => {
  let db: TestDb;
  let close: () => Promise<void>;
  let rewards: RewardsService;
  let redemptions: RedemptionsService;
  let rw: Awaited<ReturnType<typeof seedRewards>>;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    rw = await seedRewards(db);
    rewards = new RewardsService(new RewardsRepository(db));
    redemptions = new RedemptionsService(db, new RedemptionsRepository(db), new SettingsService(db));
  });
  afterAll(async () => close());

  const userWith = async (points: number): Promise<UserRow> => {
    const u = await new UsersRepository(db).create({ name: 'Ana', email: uniqueEmail(), password: 'h' });
    await setPoints(db, u.id, points);
    return (await new UsersRepository(db).findById(u.id))!;
  };

  it('lists active rewards cheapest first with numeric prices and can_afford', async () => {
    const list = await rewards.list(await userWith(200), { category: 'all' });
    expect(list.map((r) => r.brand)).toEqual(['Metro de Quito', 'Kobe Sushi & Rolls', 'Multicines', 'KFC Ecuador']);
    expect(list.find((r) => r.brand === 'Kobe Sushi & Rolls')).toMatchObject({ originalPrice: 24, promoPrice: 12, pointsCost: 150 });
    expect(list.map((r) => r.canAfford)).toEqual([true, true, false, false]);
    expect(list.find((r) => r.brand === 'Metro de Quito')!.promoPrice).toBeNull();
    expect(list.every((r) => r.userActiveCount === 0)).toBe(true);
  });

  it('filters by category', async () => {
    const user = await userWith(0);
    expect((await rewards.list(user, { category: 'comida' })).map((r) => r.brand)).toEqual(['Kobe Sushi & Rolls', 'KFC Ecuador']);
    expect((await rewards.list(user, { category: 'cine' })).map((r) => r.brand)).toEqual(['Multicines']);
    expect((await rewards.list(user, { category: 'transporte' }))).toHaveLength(1);
  });

  it('user_active_count counts only the caller’s ACTIVE redemptions of each reward', async () => {
    const user = await userWith(1000);
    const other = await userWith(1000);
    await redemptions.redeem(user, rw['Metro de Quito']!.id);
    const second = await redemptions.redeem(user, rw['Metro de Quito']!.id);
    await redemptions.redeem(user, rw['Kobe Sushi & Rolls']!.id);
    await redemptions.redeem(other, rw['Metro de Quito']!.id);
    await redemptions.markUsed(user, second.redemptionId);

    const counts = Object.fromEntries((await rewards.list(user, { category: 'all' })).map((r) => [r.brand, r.userActiveCount]));
    expect(counts).toMatchObject({ 'Metro de Quito': 1, 'Kobe Sushi & Rolls': 1, 'KFC Ecuador': 0 });
  });

  it('detail includes locations and the user’s active redemptions only', async () => {
    const user = await userWith(1000);
    const a = await redemptions.redeem(user, rw['Metro de Quito']!.id);
    const b = await redemptions.redeem(user, rw['Metro de Quito']!.id);
    await redemptions.markUsed(user, a.redemptionId);
    await redemptions.redeem(await userWith(1000), rw['Metro de Quito']!.id);

    const detail = await rewards.get(user, rw['Metro de Quito']!.id);
    expect(detail).toMatchObject({ brand: 'Metro de Quito', locations: ['Quitumbe', 'El Labrador'], userActiveCount: 1 });
    expect(detail.activeRedemptions.map((r) => r.id)).toEqual([b.redemptionId]);
    expect(detail.activeRedemptions[0]).toMatchObject({ qrPayload: b.qrPayload, status: 'ACTIVE' });
  });

  it('detail 404 for unknown or inactive rewards', async () => {
    const user = await userWith(0);
    await expect(rewards.get(user, 9999)).rejects.toBeInstanceOf(NotFoundException);
    await expect(rewards.get(user, rw['Retirada']!.id)).rejects.toBeInstanceOf(NotFoundException);
  });
});
