import { RewardsController } from './rewards.controller.js';

describe('RewardsController', () => {
  it('delegates list and get with the authenticated user', async () => {
    const svc = { list: vi.fn().mockResolvedValue('l'), get: vi.fn().mockResolvedValue('g') };
    const c = new RewardsController(svc as never);
    const user = { id: 1 } as never;
    expect(await c.list(user, { category: 'all' })).toBe('l');
    expect(svc.list).toHaveBeenCalledWith(user, { category: 'all' });
    expect(await c.get(user, 5)).toBe('g');
    expect(svc.get).toHaveBeenCalledWith(user, 5);
  });
});
