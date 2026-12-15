import { DeliveriesController } from './deliveries.controller.js';
import { StationsController } from './stations.controller.js';

describe('Recycling controllers', () => {
  it('stations delegate list and get', async () => {
    const svc = { list: vi.fn().mockResolvedValue('l'), get: vi.fn().mockResolvedValue('g') };
    const c = new StationsController(svc as never);
    expect(await c.list({ zone: 'SUR' })).toBe('l');
    expect(svc.list).toHaveBeenCalledWith({ zone: 'SUR' });
    expect(await c.get(3)).toBe('g');
    expect(svc.get).toHaveBeenCalledWith(3);
  });

  it('deliveries pass the authenticated user', async () => {
    const svc = { create: vi.fn().mockResolvedValue('c'), list: vi.fn().mockResolvedValue('h') };
    const c = new DeliveriesController(svc as never);
    const user = { id: 9 } as never;
    const body = { station_id: 1, qr_session_token: 'x'.repeat(12), items: [{ material: 'PET' as const, weight_kg: 1 }] };
    expect(await c.create(user, body)).toBe('c');
    expect(svc.create).toHaveBeenCalledWith(user, body);
    expect(await c.list(user, { page: 1, per_page: 10 })).toBe('h');
    expect(svc.list).toHaveBeenCalledWith(user, { page: 1, per_page: 10 });
  });
});
