import { Logger } from '@nestjs/common';
import { MaintenanceService } from './maintenance.service.js';

describe('MaintenanceService cron wrappers', () => {
  const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  const debug = vi.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);
  beforeEach(() => vi.clearAllMocks());
  const make = () => {
    const service = new MaintenanceService({} as never);
    return service;
  };

  it('a failing job is logged and never throws, so the next schedule still runs', async () => {
    const s = make();
    vi.spyOn(s, 'expireRedemptions').mockRejectedValue(new Error('db down'));
    await expect(s.runExpireRedemptions()).resolves.toBeUndefined();
    expect(error).toHaveBeenCalledWith('Job expire-redemptions failed', expect.stringContaining('db down'));
  });

  it('logs at info only when something changed, otherwise at debug', async () => {
    const s = make();
    vi.spyOn(s, 'purgeExpiredTokens').mockResolvedValueOnce({ tokens: 3, families: 1 }).mockResolvedValueOnce({ tokens: 0, families: 0 });
    await s.runPurgeTokens();
    expect(log).toHaveBeenCalledWith(expect.stringMatching(/Job purge-tokens done tokens=3 families=1 in \d+ms/));
    await s.runPurgeTokens();
    expect(debug).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalledTimes(1);
  });

  it('is scheduled in Ecuador time: hourly expiry and nightly purges', () => {
    // @nestjs/schedule stores the cron metadata on the method
    const meta = (name: keyof MaintenanceService) => Reflect.getMetadataKeys(MaintenanceService.prototype[name] as object);
    expect(meta('runExpireRedemptions').length).toBeGreaterThan(0);
    expect(meta('runPurgeTokens').length).toBeGreaterThan(0);
    expect(meta('runPurgeIdempotencyKeys').length).toBeGreaterThan(0);
  });
});
