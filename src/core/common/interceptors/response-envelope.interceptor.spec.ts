import { of, lastValueFrom } from 'rxjs';
import { ResponseEnvelopeInterceptor, snakeCaseKeys } from './response-envelope.interceptor.js';

describe('ResponseEnvelopeInterceptor', () => {
  const run = (body: unknown) =>
    lastValueFrom(new ResponseEnvelopeInterceptor().intercept({} as never, { handle: () => of(body) }));

  it('wraps in { success, data } with snake_case keys, deeply', async () => {
    expect(await run({ accessToken: 'a', user: { pointsBalance: 1, items: [{ weightKg: 2 }] } })).toEqual({
      success: true,
      data: { access_token: 'a', user: { points_balance: 1, items: [{ weight_kg: 2 }] } },
    });
  });
  it('leaves empty (204) bodies untouched', async () => {
    expect(await run(undefined)).toBeUndefined();
  });
  it('serializes dates', () => {
    expect(snakeCaseKeys({ createdAt: new Date('2026-01-01T00:00:00Z') })).toEqual({
      created_at: '2026-01-01T00:00:00.000Z',
    });
  });
});
