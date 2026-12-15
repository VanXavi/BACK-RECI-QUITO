import { createCache } from 'cache-manager';
import { resetEnvCache } from '../config/env.js';
import { CacheService } from './cache.service.js';

describe('CacheService (in-memory)', () => {
  const original = { ...process.env };
  const setup = (enabled = true) => {
    process.env.DATABASE_URL = 'postgresql://x:y@localhost:5432/z';
    process.env.AUTH_SECRET = '0123456789abcdef0123456789abcdef';
    process.env.DOCS_PUBLIC = 'true';
    process.env.CACHE_ENABLED = String(enabled);
    resetEnvCache();
    return new CacheService(createCache() as never);
  };
  afterEach(() => { process.env = { ...original }; resetEnvCache(); vi.useRealTimers(); });

  it('loads once and serves the next reads from memory, keeping Dates intact', async () => {
    const cache = setup();
    const loader = vi.fn().mockResolvedValue([{ id: 1, createdAt: new Date('2026-01-01T00:00:00Z') }]);
    type Row = { id: number; createdAt: Date };
    const a = await cache.getOrLoad<Row[]>('g', 'k', 60_000, loader);
    const b = await cache.getOrLoad<Row[]>('g', 'k', 60_000, loader);
    expect(loader).toHaveBeenCalledTimes(1);
    expect(b).toEqual(a);
    expect(b[0]!.createdAt).toBeInstanceOf(Date);
  });

  it('keys are independent', async () => {
    const cache = setup();
    expect(await cache.getOrLoad('g', 'a', 1000, async () => 'A')).toBe('A');
    expect(await cache.getOrLoad('g', 'b', 1000, async () => 'B')).toBe('B');
    expect(await cache.getOrLoad('other', 'a', 1000, async () => 'X')).toBe('X');
  });

  it('expires after the ttl', async () => {
    vi.useFakeTimers();
    const cache = setup();
    const loader = vi.fn().mockResolvedValueOnce('old').mockResolvedValueOnce('new');
    expect(await cache.getOrLoad('g', 'k', 1000, loader)).toBe('old');
    await vi.advanceTimersByTimeAsync(1500);
    expect(await cache.getOrLoad('g', 'k', 1000, loader)).toBe('new');
  });

  it('invalidate forgets only that group', async () => {
    const cache = setup();
    await cache.getOrLoad('rewards', 'all', 60_000, async () => 'r1');
    await cache.getOrLoad('stations', 'all', 60_000, async () => 's1');
    await cache.invalidate('rewards');
    expect(await cache.getOrLoad('rewards', 'all', 60_000, async () => 'r2')).toBe('r2');
    expect(await cache.getOrLoad('stations', 'all', 60_000, async () => 's2')).toBe('s1');
    await expect(cache.invalidate('never-used')).resolves.toBeUndefined();
  });

  it('a failing loader is not cached and the error propagates', async () => {
    const cache = setup();
    const loader = vi.fn().mockRejectedValueOnce(new Error('db down')).mockResolvedValueOnce('ok');
    await expect(cache.getOrLoad('g', 'k', 1000, loader)).rejects.toThrow('db down');
    expect(await cache.getOrLoad('g', 'k', 1000, loader)).toBe('ok');
  });

  it('CACHE_ENABLED=false bypasses it entirely', async () => {
    const cache = setup(false);
    const loader = vi.fn().mockResolvedValue('v');
    await cache.getOrLoad('g', 'k', 1000, loader);
    await cache.getOrLoad('g', 'k', 1000, loader);
    expect(loader).toHaveBeenCalledTimes(2);
  });
});
