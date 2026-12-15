import type { ExecutionContext } from '@nestjs/common';
import type { AuthenticationRegistry } from '@nestjs/authentication';
import { resetEnvCache } from '../../../core/config/env.js';
import { MARK_USED_PATH, ValidatorKeyProvider } from './validator-key.provider.js';

const KEY = 'validator-key-0123456789';
const ctx = (method: string, url: string, key?: string) =>
  ({
    switchToHttp: () => ({ getRequest: () => ({ method, url, headers: key ? { 'x-validator-key': key } : {} }) }),
  }) as unknown as ExecutionContext;

describe('ValidatorKeyProvider', () => {
  const original = { ...process.env };
  const registry = { registerProvider: vi.fn() };
  const provider = new ValidatorKeyProvider(registry as unknown as AuthenticationRegistry);
  // `header()` reads from the request headers of the HTTP context
  (provider as unknown as { header: unknown }).header = (c: ExecutionContext, name: string) =>
    (c.switchToHttp().getRequest() as { headers: Record<string, string> }).headers[name];

  afterEach(() => { process.env = { ...original }; resetEnvCache(); });
  const withKey = (k: string | undefined) => {
    process.env.DATABASE_URL = 'postgresql://x:y@localhost:5432/z';
    process.env.AUTH_SECRET = '0123456789abcdef0123456789abcdef';
    process.env.DOCS_PUBLIC = 'true';
    if (k) process.env.VALIDATOR_API_KEY = k; else delete process.env.VALIDATOR_API_KEY; resetEnvCache(); };

  it('registers after the JWT provider', () => {
    expect(registry.registerProvider).toHaveBeenCalledWith(provider, { order: 10 });
  });
  it('authenticates only PATCH …/mark-used with the right key', () => {
    withKey(KEY);
    expect(provider.authenticate(ctx('PATCH', '/api/v1/redemptions/5/mark-used', KEY))).toEqual({ user: { validator: true } });
    expect(provider.authenticate(ctx('PATCH', '/api/v1/redemptions/5/mark-used?x=1', KEY))).not.toBeNull();
  });
  it('refuses wrong key, missing key, other methods and other routes', () => {
    withKey(KEY);
    expect(provider.authenticate(ctx('PATCH', '/api/v1/redemptions/5/mark-used', 'x'.repeat(KEY.length)))).toBeNull();
    expect(provider.authenticate(ctx('PATCH', '/api/v1/redemptions/5/mark-used'))).toBeNull();
    expect(provider.authenticate(ctx('GET', '/api/v1/redemptions/5/mark-used', KEY))).toBeNull();
    expect(provider.authenticate(ctx('GET', '/api/v1/redemptions', KEY))).toBeNull();
    expect(provider.authenticate(ctx('PATCH', '/api/v1/redemptions/abc/mark-used', KEY))).toBeNull();
    expect(provider.authenticate(ctx('PATCH', '/api/v1/user/profile', KEY))).toBeNull();
  });
  it('is disabled when VALIDATOR_API_KEY is unset', () => {
    withKey(undefined);
    expect(provider.authenticate(ctx('PATCH', '/api/v1/redemptions/5/mark-used', KEY))).toBeNull();
  });
  it('path matcher', () => {
    expect(MARK_USED_PATH.test('/api/v1/redemptions/12/mark-used')).toBe(true);
    expect(MARK_USED_PATH.test('/api/v1/redemptions/12/mark-used/')).toBe(true);
    expect(MARK_USED_PATH.test('/api/v1/redemptions/12/mark-used/extra')).toBe(false);
  });
});
