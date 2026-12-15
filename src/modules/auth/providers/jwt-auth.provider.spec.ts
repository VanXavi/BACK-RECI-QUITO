import type { AuthenticationRegistry } from '@nestjs/authentication';
import { JwtAuthProvider } from './jwt-auth.provider.js';

describe('JwtAuthProvider.validate', () => {
  const user = { id: 7, name: 'Ana' };
  const findById = vi.fn(async (id: number) => (id === 7 ? user : null));
  const registry = { registerProvider: vi.fn() };
  const provider = new JwtAuthProvider({ findById } as never, registry as unknown as AuthenticationRegistry);
  const validate = (claims: Record<string, unknown>) =>
    (provider as unknown as { validate(c: unknown): Promise<unknown> }).validate(claims);

  it('registers itself first in the provider chain', () => {
    expect(registry.registerProvider).toHaveBeenCalledWith(provider, { order: 0 });
  });
  it('loads the user from the numeric sub claim', async () => {
    expect(await validate({ sub: '7' })).toBe(user);
  });
  it('rejects missing, non numeric or unknown subjects', async () => {
    expect(await validate({})).toBeNull();
    expect(await validate({ sub: 'abc' })).toBeNull();
    expect(await validate({ sub: '1.5' })).toBeNull();
    expect(await validate({ sub: '99' })).toBeNull();
  });
});
