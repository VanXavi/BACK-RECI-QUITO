import { AuthController } from './auth.controller.js';

describe('AuthController', () => {
  const auth = { register: vi.fn(), login: vi.fn(), refresh: vi.fn(), logout: vi.fn() };
  const controller = new AuthController(auth as never);
  beforeEach(() => vi.clearAllMocks());

  it('delegates register and login with the validated body', async () => {
    auth.register.mockResolvedValue('r'); auth.login.mockResolvedValue('l');
    const reg = { name: 'A', email: 'a@b.co', password: 'x', password_confirmation: 'x' };
    expect(await controller.register(reg)).toBe('r');
    expect(auth.register).toHaveBeenCalledWith(reg);
    expect(await controller.login({ email: 'a@b.co', password: 'x' })).toBe('l');
  });

  it('refresh passes only the token', async () => {
    await controller.refresh({ refresh_token: 'rt' });
    expect(auth.refresh).toHaveBeenCalledWith('rt');
  });

  it('logout passes the current user id and optional token', async () => {
    await controller.logout({ id: 5 } as never, { refresh_token: 'rt' });
    expect(auth.logout).toHaveBeenCalledWith(5, 'rt');
    await controller.logout({ id: 5 } as never, {});
    expect(auth.logout).toHaveBeenLastCalledWith(5, undefined);
  });
});
