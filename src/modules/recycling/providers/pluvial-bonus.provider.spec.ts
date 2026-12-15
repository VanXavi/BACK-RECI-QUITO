import { WeatherPluvialBonusProvider } from './pluvial-bonus.provider.js';

describe('WeatherPluvialBonusProvider', () => {
  it('returns the multiplier of the sector pluvial status', async () => {
    const weather = { getPluvialStatus: vi.fn().mockResolvedValueOnce({ multiplier: 1.1 }).mockResolvedValueOnce({ multiplier: 1 }) };
    const provider = new WeatherPluvialBonusProvider(weather as never);
    expect(await provider.multiplierFor('Quitumbe')).toBe(1.1);
    expect(weather.getPluvialStatus).toHaveBeenCalledWith('Quitumbe');
    expect(await provider.multiplierFor(null)).toBe(1);
  });
});
