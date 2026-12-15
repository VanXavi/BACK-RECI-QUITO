import { of, lastValueFrom } from 'rxjs';
import { ResponseEnvelopeInterceptor, snakeCaseKeys } from './response-envelope.interceptor.js';

describe('ResponseEnvelopeInterceptor', () => {
  const ctx = (url: string) => ({ switchToHttp: () => ({ getRequest: () => ({ url }) }) }) as never;
  const run = (body: unknown, url = '/api/v1/x') =>
    lastValueFrom(new ResponseEnvelopeInterceptor().intercept(ctx(url), { handle: () => of(body) }));

  it('wraps in { success, data } with snake_case keys, deeply', async () => {
    expect(await run({ accessToken: 'a', user: { pointsBalance: 1, items: [{ weightKg: 2 }] } })).toEqual({
      success: true,
      data: { access_token: 'a', user: { points_balance: 1, items: [{ weight_kg: 2 }] } },
    });
  });
  it('leaves empty (204) bodies untouched', async () => {
    expect(await run(undefined)).toBeUndefined();
  });
  it('leaves the health probes in their standard format', async () => {
    expect(await run({ status: 'ok', uptime_seconds: 1 }, '/health')).toEqual({ status: 'ok', uptime_seconds: 1 });
    expect(await run({ status: 'ok' }, '/ready?x=1')).toEqual({ status: 'ok' });
    expect(await run({ a: 1 }, '/api/v1/health-like')).toEqual({ success: true, data: { a: 1 } });
  });
  it('serializes dates', () => {
    expect(snakeCaseKeys({ createdAt: new Date('2026-01-01T00:00:00Z') })).toEqual({
      created_at: '2026-01-01T00:00:00.000Z',
    });
  });
});
