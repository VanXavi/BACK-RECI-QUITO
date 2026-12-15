import { NotFoundException } from '@nestjs/common';
import { RewardsService } from './rewards.service.js';

const reward = (over: object = {}) => ({
  id: 1, brand: 'Kobe', title: 'Combo', subtitle: null, category: 'comida', pointsCost: 150, originalPrice: '24.00',
  promoPrice: '12.00', redemptionType: 'COUPON_CODE', imageUrl: null, logoUrl: null, terms: null, locations: ['KOBE Quito'],
  isActive: true, createdAt: new Date(), ...over,
});

describe('RewardsService (unit)', () => {
  const repo = { listActive: vi.fn(), findActive: vi.fn(), activeCounts: vi.fn(), activeRedemptions: vi.fn() };
  const service = new RewardsService(repo as never);
  beforeEach(() => vi.resetAllMocks());

  it('converts prices to numbers, computes can_afford at the exact boundary and merges counts', async () => {
    repo.listActive.mockResolvedValue([reward(), reward({ id: 2, pointsCost: 151, promoPrice: null })]);
    repo.activeCounts.mockResolvedValue(new Map([[1, 3]]));
    const list = await service.list({ pointsBalance: 150 } as never, { category: 'all' });
    expect(repo.listActive).toHaveBeenCalledWith(undefined);
    expect(list[0]).toMatchObject({ originalPrice: 24, promoPrice: 12, canAfford: true, userActiveCount: 3 });
    expect(list[1]).toMatchObject({ promoPrice: null, canAfford: false, userActiveCount: 0 });
    expect(list[0]).not.toHaveProperty('isActive');
  });

  it('passes the category filter', async () => {
    repo.listActive.mockResolvedValue([]); repo.activeCounts.mockResolvedValue(new Map());
    await service.list({ id: 1, pointsBalance: 0 } as never, { category: 'cine' });
    expect(repo.listActive).toHaveBeenCalledWith('cine');
  });

  it('detail adds locations/active redemptions; 404 when missing', async () => {
    repo.findActive.mockResolvedValueOnce(reward()).mockResolvedValueOnce(null);
    repo.activeRedemptions.mockResolvedValue([{ id: 9 }]);
    expect(await service.get({ id: 1, pointsBalance: 0 } as never, 1)).toMatchObject({
      locations: ['KOBE Quito'], activeRedemptions: [{ id: 9 }], userActiveCount: 1,
    });
    await expect(service.get({ id: 1 } as never, 2)).rejects.toBeInstanceOf(NotFoundException);
  });
});
