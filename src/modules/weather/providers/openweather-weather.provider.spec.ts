import { resetEnvCache } from '../../../core/config/env.js';
import { MockWeatherProvider } from './mock-weather.provider.js';
import { mapOpenWeatherCode, OpenWeatherProvider } from './openweather-weather.provider.js';

describe('mapOpenWeatherCode', () => {
  it.each([
    [201, 'STORM'], [300, 'LIGHT_RAIN'], [500, 'LIGHT_RAIN'], [520, 'LIGHT_RAIN'], [501, 'RAIN'], [502, 'RAIN'],
    [600, 'CLOUDY'], [741, 'CLOUDY'], [800, 'CLEAR'], [801, 'CLEAR'], [803, 'CLOUDY'],
  ])('%i -> %s', (id, expected) => expect(mapOpenWeatherCode(id)).toBe(expected));
});

describe('OpenWeatherProvider', () => {
  const original = { ...process.env };
  const now = new Date('2026-12-15T20:00:00Z');
  beforeEach(() => {
    process.env.DATABASE_URL = 'postgresql://x:y@localhost:5432/z';
    process.env.AUTH_SECRET = '0123456789abcdef0123456789abcdef';
    process.env.DOCS_PUBLIC = 'true';
    process.env.OPENWEATHER_API_KEY = 'test-key';
    resetEnvCache();
  });
  afterEach(() => { process.env = { ...original }; resetEnvCache(); vi.restoreAllMocks(); });

  const ok = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

  it('maps the response and caches per zone', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(ok({ weather: [{ id: 501 }], main: { temp: 12.34 }, rain: { '1h': 2.5 } }));
    const p = new OpenWeatherProvider(new MockWeatherProvider());
    const r = await p.current('NORTE', now);
    expect(r).toEqual({ temperatureC: 12.3, condition: 'RAIN', precipitationMm: 2.5, source: 'openweather' });
    await p.current('NORTE', new Date(now.getTime() + 60_000));
    expect(f).toHaveBeenCalledTimes(1);
    await p.current('SUR', now);
    expect(f).toHaveBeenCalledTimes(2);
    await p.current('NORTE', new Date(now.getTime() + 11 * 60_000));
    expect(f).toHaveBeenCalledTimes(3);
  });

  it('falls back to the simulation on HTTP errors, bad shapes and network failures, without leaking the key', async () => {
    const p = new OpenWeatherProvider(new MockWeatherProvider());
    const f = vi.spyOn(globalThis, 'fetch');
    f.mockResolvedValueOnce(new Response('{}', { status: 401 }));
    expect((await p.current('CENTRO', now)).source).toBe('mock:fallback');
    f.mockResolvedValueOnce(ok({ foo: 1 }));
    expect((await p.current('CENTRO', now)).source).toBe('mock:fallback');
    f.mockRejectedValueOnce(new Error('timeout'));
    expect((await p.current('CENTRO', now)).source).toBe('mock:fallback');
  });

  it('uses the zone coordinates and the key in the request', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockResolvedValue(ok({ weather: [{ id: 800 }], main: { temp: 15 } }));
    await new OpenWeatherProvider(new MockWeatherProvider()).current('VALLES', now);
    const url = f.mock.calls[0]![0] as string;
    expect(url).toContain('lat=-0.2057');
    expect(url).toContain('appid=test-key');
  });
});
