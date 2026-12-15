import { DashboardService, nextGoal } from './dashboard.service.js';

const reward = (id: number, pointsCost: number, over: object = {}) => ({
  id, brand: `B${id}`, title: `T${id}`, subtitle: null, category: 'comida', pointsCost, originalPrice: null, promoPrice: null,
  redemptionType: 'COUPON_CODE', imageUrl: null, logoUrl: null, terms: null, locations: [], isActive: true, createdAt: new Date(), ...over,
}) as never;
const catalog = [reward(1, 80), reward(2, 150), reward(3, 300), reward(4, 220)];

describe('nextGoal', () => {
  it('picks the cheapest reward above the balance with remaining points and progress', () => {
    const g = nextGoal(100, catalog)!;
    expect(g.reward).toMatchObject({ id: 2, pointsCost: 150 });
    expect(g).toMatchObject({ pointsNeeded: 50, progressPct: 66 });
  });
  it('an exactly affordable reward is not the goal (the next one is)', () => {
    expect(nextGoal(150, catalog)!.reward.id).toBe(4);
  });
  it('zero balance targets the cheapest; balance above everything has no goal', () => {
    expect(nextGoal(0, catalog)).toMatchObject({ reward: { id: 1 }, pointsNeeded: 80, progressPct: 0 });
    expect(nextGoal(10_000, catalog)).toBeNull();
    expect(nextGoal(5, [])).toBeNull();
  });
  it('breaks cost ties by id', () => {
    expect(nextGoal(0, [reward(9, 50), reward(5, 50)])!.reward.id).toBe(5);
  });
});

describe('DashboardService (unit)', () => {
  const rewards = { listActive: vi.fn().mockResolvedValue(catalog) };
  const deliveries = { listForUser: vi.fn().mockResolvedValue({ total: 1, rows: [{ id: 7, stationId: 1, stationName: 'S', stationCode: 'ST-001', totalWeightKg: 1, containersDiverted: 40, pointsEarned: 12, rainBonusApplied: false, createdAt: new Date(), items: [] }] }) };
  const weather = { getPluvialStatus: vi.fn().mockResolvedValue({ rainBonusActive: true }) };
  const service = new DashboardService(rewards as never, deliveries as never, weather as never);
  const user = { id: 3, name: 'Ana', sector: 'Quitumbe', pointsBalance: 160, totalKgRecovered: '12.50', totalContainersDiverted: 300 } as never;

  it('assembles balance, level, goal, quick rewards (affordable, cheapest first) and recent deliveries', async () => {
    const s = await service.summary(user);
    expect(deliveries.listForUser).toHaveBeenCalledWith(3, { page: 1, perPage: 5 });
    expect(s).toMatchObject({
      user: { id: 3, name: 'Ana', sector: 'Quitumbe' }, pointsBalance: 160, totalKgRecovered: 12.5, totalContainersDiverted: 300,
      level: { name: 'Brote' }, nextGoal: { reward: { id: 4 }, pointsNeeded: 60, progressPct: 72 },
    });
    expect(s.quickRewards.map((r) => r.id)).toEqual([1, 2]);
    expect(s.quickRewards.every((r) => r.canAfford)).toBe(true);
    expect(s.recentDeliveries).toHaveLength(1);
  });

  it('caps quick rewards at 4', async () => {
    rewards.listActive.mockResolvedValueOnce(Array.from({ length: 7 }, (_, i) => reward(i + 1, 10 + i)));
    expect((await service.summary(user)).quickRewards).toHaveLength(4);
  });

  it('pluvialStatus uses the user sector', async () => {
    expect(await service.pluvialStatus(user)).toEqual({ rainBonusActive: true });
    expect(weather.getPluvialStatus).toHaveBeenCalledWith('Quitumbe');
  });
});
