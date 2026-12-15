import { listRedemptionsQuerySchema, redeemSchema, redemptionIdParamSchema } from './redemptions.schemas.js';

describe('redemptions schemas', () => {
  it('redeem needs an integer reward_id', () => {
    expect(redeemSchema.safeParse({ reward_id: 1 }).success).toBe(true);
    for (const bad of [{}, { reward_id: '1' }, { reward_id: 0 }, { reward_id: 1.5 }, { reward_id: -3 }]) {
      expect(redeemSchema.safeParse(bad).success).toBe(false);
    }
  });
  it('list query coerces reward_id and validates status', () => {
    expect(listRedemptionsQuerySchema.parse({ status: 'ACTIVE', reward_id: '2' })).toEqual({ status: 'ACTIVE', reward_id: 2 });
    expect(listRedemptionsQuerySchema.parse({})).toEqual({});
    expect(listRedemptionsQuerySchema.safeParse({ status: 'DONE' }).success).toBe(false);
    expect(listRedemptionsQuerySchema.safeParse({ reward_id: 'x' }).success).toBe(false);
  });
  it('id param', () => {
    expect(redemptionIdParamSchema.parse('7')).toBe(7);
    expect(redemptionIdParamSchema.safeParse('0').success).toBe(false);
    expect(redemptionIdParamSchema.safeParse('abc').success).toBe(false);
  });
});
