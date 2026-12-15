import { DashboardController } from './dashboard.controller.js';

describe('DashboardController', () => {
  it('delegates with the authenticated user', async () => {
    const svc = { summary: vi.fn().mockResolvedValue('s'), pluvialStatus: vi.fn().mockResolvedValue('p') };
    const c = new DashboardController(svc as never);
    const user = { id: 1 } as never;
    expect(await c.summary(user)).toBe('s');
    expect(await c.pluvialStatus(user)).toBe('p');
    expect(svc.summary).toHaveBeenCalledWith(user);
    expect(svc.pluvialStatus).toHaveBeenCalledWith(user);
  });
});
