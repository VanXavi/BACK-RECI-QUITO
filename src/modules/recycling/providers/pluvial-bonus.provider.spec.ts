import { resetEnvCache } from '../../../core/config/env.js';
import { FlagPluvialBonusProvider } from './pluvial-bonus.provider.js';

describe('FlagPluvialBonusProvider', () => {
  const original = { ...process.env };
  afterEach(() => { process.env = { ...original }; resetEnvCache(); });

  it('is 1 by default and 1.10 when RAIN_BONUS_ACTIVE=true', async () => {
    process.env.RAIN_BONUS_ACTIVE = 'false'; resetEnvCache();
    expect(await new FlagPluvialBonusProvider().multiplierFor()).toBe(1);
    process.env.RAIN_BONUS_ACTIVE = 'true'; resetEnvCache();
    expect(await new FlagPluvialBonusProvider().multiplierFor()).toBe(1.1);
  });
});
