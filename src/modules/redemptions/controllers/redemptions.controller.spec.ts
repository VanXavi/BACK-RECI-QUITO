import { RedemptionsController } from './redemptions.controller.js';

describe('RedemptionsController', () => {
  const svc = {
    redeem: vi.fn().mockResolvedValue('r'), list: vi.fn().mockResolvedValue('l'),
    get: vi.fn().mockResolvedValue('g'), markUsed: vi.fn().mockResolvedValue('m'),
  };
  const c = new RedemptionsController(svc as never);
  const user = { id: 4 } as never;

  it('redeem passes the reward id', async () => {
    expect(await c.redeem(user, { reward_id: 7 })).toBe('r');
    expect(svc.redeem).toHaveBeenCalledWith(user, 7, undefined);
  });

  it('redeem forwards a valid Idempotency-Key and rejects a malformed one with 422', async () => {
    await c.redeem(user, { reward_id: 7 }, 'key-abcdef-99');
    expect(svc.redeem).toHaveBeenLastCalledWith(user, 7, 'key-abcdef-99');
    expect(() => c.redeem(user, { reward_id: 7 }, 'bad key!')).toThrow(/Idempotency-Key/);
  });
  it('list/get delegate with the user', async () => {
    expect(await c.list(user, { status: 'ACTIVE' })).toBe('l');
    expect(svc.list).toHaveBeenCalledWith(user, { status: 'ACTIVE' });
    expect(await c.get(user, 9)).toBe('g');
    expect(svc.get).toHaveBeenCalledWith(user, 9);
  });
  it('markUsed accepts a user or the validator principal', async () => {
    await c.markUsed(user, 3);
    expect(svc.markUsed).toHaveBeenLastCalledWith(user, 3);
    await c.markUsed({ validator: true }, 3);
    expect(svc.markUsed).toHaveBeenLastCalledWith({ validator: true }, 3);
  });
});
