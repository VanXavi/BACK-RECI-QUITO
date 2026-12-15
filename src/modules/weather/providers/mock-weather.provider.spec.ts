import { resetEnvCache } from '../../../core/config/env.js';
import { MockWeatherProvider, quitoHour, simulatedCondition } from './mock-weather.provider.js';

describe('MockWeatherProvider', () => {
  const original = { ...process.env };
  const env = (forced?: string) => {
    process.env.DATABASE_URL = 'postgresql://x:y@localhost:5432/z';
    process.env.AUTH_SECRET = '0123456789abcdef0123456789abcdef';
    process.env.DOCS_PUBLIC = 'true';
    if (forced) process.env.WEATHER_MOCK_CONDITION = forced; else delete process.env.WEATHER_MOCK_CONDITION;
    resetEnvCache();
  };
  afterEach(() => { process.env = { ...original }; resetEnvCache(); });

  it('quito hour is UTC-5', () => {
    expect(quitoHour(new Date('2026-12-15T20:30:00Z'))).toBe(15);
    expect(quitoHour(new Date('2026-12-15T03:00:00Z'))).toBe(22);
  });

  it('is deterministic for the same zone and 3-hour block, and always a valid condition', () => {
    const t = new Date('2026-12-15T20:10:00Z');
    expect(simulatedCondition('NORTE', t)).toBe(simulatedCondition('NORTE', new Date('2026-12-15T20:50:00Z')));
    const valid = ['CLEAR', 'CLOUDY', 'LIGHT_RAIN', 'RAIN', 'STORM'];
    for (const zone of ['NORTE', 'CENTRO', 'SUR', 'VALLES'] as const) expect(valid).toContain(simulatedCondition(zone, t));
  });

  it('rains far more in the afternoon than in the morning (over many days)', () => {
    const rainy = (hourUtc: number) => {
      let n = 0;
      for (let d = 1; d <= 28; d++) for (const zone of ['NORTE', 'CENTRO', 'SUR', 'VALLES'] as const) {
        const c = simulatedCondition(zone, new Date(Date.UTC(2026, 10, d, hourUtc)));
        if (c === 'LIGHT_RAIN' || c === 'RAIN' || c === 'STORM') n++;
      }
      return n;
    };
    expect(rainy(20)).toBeGreaterThan(rainy(13) * 2); // 15:00 vs 08:00 Quito
  });

  it('gives plausible Quito temperatures and cooler air when it rains', async () => {
    env('CLEAR');
    const p = new MockWeatherProvider();
    const t = new Date('2026-12-15T19:00:00Z');
    const clear = await p.current('CENTRO', t);
    expect(clear).toMatchObject({ condition: 'CLEAR', precipitationMm: 0, source: 'mock:forced' });
    expect(clear.temperatureC).toBeGreaterThan(8);
    expect(clear.temperatureC).toBeLessThan(25);
    env('RAIN');
    const rain = await p.current('CENTRO', t);
    expect(rain.temperatureC).toBe(clear.temperatureC - 2);
    expect(rain.precipitationMm).toBeGreaterThan(0);
  });

  it('valles are warmer than the city', async () => {
    env('CLEAR');
    const t = new Date('2026-12-15T19:00:00Z');
    const p = new MockWeatherProvider();
    expect((await p.current('VALLES', t)).temperatureC).toBeGreaterThan((await p.current('NORTE', t)).temperatureC);
  });

  it('unforced uses the simulation and reports source mock', async () => {
    env();
    const r = await new MockWeatherProvider().current('SUR', new Date('2026-12-15T20:00:00Z'));
    expect(r.source).toBe('mock');
  });
});
