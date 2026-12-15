import { resetEnvCache } from '../../../core/config/env.js';
import type { WeatherCondition } from '../providers/weather.provider.js';
import { RAIN_BONUS_MULTIPLIER, WeatherService } from './weather.service.js';

describe('WeatherService (bono por lluvia)', () => {
  const original = { ...process.env };
  const setup = (condition: WeatherCondition, forceBonus = false) => {
    process.env.DATABASE_URL = 'postgresql://x:y@localhost:5432/z';
    process.env.AUTH_SECRET = '0123456789abcdef0123456789abcdef';
    process.env.DOCS_PUBLIC = 'true';
    process.env.RAIN_BONUS_ACTIVE = String(forceBonus);
    resetEnvCache();
    const current = vi.fn().mockResolvedValue({ temperatureC: 13.2, condition, precipitationMm: 2, source: 'fake' });
    return { current, service: new WeatherService({ current }) };
  };
  afterEach(() => { process.env = { ...original }; resetEnvCache(); });

  it('multiplier constant is 1.10', () => expect(RAIN_BONUS_MULTIPLIER).toBe(1.1));

  it.each([['LIGHT_RAIN'], ['RAIN'], ['STORM']] as const)('%s activates the bonus', async (c) => {
    const { service } = setup(c);
    expect(await service.getPluvialStatus('Sector Yavirac · Quito')).toMatchObject({
      rainBonusActive: true, multiplier: 1.1, weatherCondition: c, zone: 'CENTRO', temperatureC: 13.2,
    });
  });

  it.each([['CLEAR'], ['CLOUDY']] as const)('%s has no bonus', async (c) => {
    const { service } = setup(c);
    expect(await service.getPluvialStatus('Cumbayá')).toMatchObject({ rainBonusActive: false, multiplier: 1, zone: 'VALLES' });
  });

  it('RAIN_BONUS_ACTIVE forces the bonus even with clear skies and says so', async () => {
    const { service } = setup('CLEAR', true);
    const status = await service.getPluvialStatus(null);
    expect(status).toMatchObject({ rainBonusActive: true, multiplier: 1.1, weatherCondition: 'CLEAR' });
    expect(status.message).toMatch(/campaña/);
  });

  it('asks the provider for the zone of the sector at the given time and returns a Spanish message and label', async () => {
    const { service, current } = setup('RAIN');
    const now = new Date('2026-12-15T20:00:00Z');
    const status = await service.getPluvialStatus('Quitumbe', now);
    expect(current).toHaveBeenCalledWith('SUR', now);
    expect(status).toMatchObject({ weatherLabel: 'Lluvia', updatedAt: now, source: 'fake', sector: 'Quitumbe' });
    expect(status.message).toMatch(/\+10% de PUNTOS/);
  });

  it('every condition has its own message', async () => {
    const messages = new Set<string>();
    for (const c of ['CLEAR', 'CLOUDY', 'LIGHT_RAIN', 'RAIN', 'STORM'] as const) messages.add((await setup(c).service.getPluvialStatus('x')).message);
    expect(messages.size).toBe(5);
  });
});
