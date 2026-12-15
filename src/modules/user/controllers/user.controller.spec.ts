import { UserController } from './user.controller.js';

describe('UserController', () => {
  const service = { getProfile: vi.fn().mockResolvedValue('p'), updateProfile: vi.fn().mockResolvedValue('u') };
  const controller = new UserController(service as never);
  const user = { id: 1 } as never;

  it('GET delegates with the authenticated user', async () => {
    expect(await controller.getProfile(user)).toBe('p');
    expect(service.getProfile).toHaveBeenCalledWith(user);
  });
  it('PUT delegates user and body', async () => {
    expect(await controller.updateProfile(user, { name: 'N' })).toBe('u');
    expect(service.updateProfile).toHaveBeenCalledWith(user, { name: 'N' });
  });
});
