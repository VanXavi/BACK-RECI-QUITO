import { buildLogger, logLevelsFor, resolveLogFormat, resolveLogLevel } from './logger.config.js';

describe('logger config', () => {
  it('defaults the level by environment and honours LOG_LEVEL', () => {
    expect(resolveLogLevel({ NODE_ENV: 'production' })).toBe('log');
    expect(resolveLogLevel({ NODE_ENV: 'development' })).toBe('debug');
    expect(resolveLogLevel({ NODE_ENV: 'test' })).toBe('error');
    expect(resolveLogLevel({ NODE_ENV: 'production', LOG_LEVEL: 'verbose' })).toBe('verbose');
  });
  it('a level enables itself and everything less verbose, fatal always', () => {
    expect(logLevelsFor('error')).toEqual(['error', 'fatal']);
    expect(logLevelsFor('warn')).toEqual(['error', 'warn', 'fatal']);
    expect(logLevelsFor('log')).toEqual(['error', 'warn', 'log', 'fatal']);
    expect(logLevelsFor('verbose')).toContain('debug');
  });
  it('json in production, pretty otherwise, overridable', () => {
    expect(resolveLogFormat({ NODE_ENV: 'production' })).toBe('json');
    expect(resolveLogFormat({ NODE_ENV: 'development' })).toBe('pretty');
    expect(resolveLogFormat({ NODE_ENV: 'production', LOG_FORMAT: 'pretty' })).toBe('pretty');
    expect(resolveLogFormat({ NODE_ENV: 'development', LOG_FORMAT: 'json' })).toBe('json');
  });
  it('builds a logger that respects the level', () => {
    const logger = buildLogger({ NODE_ENV: 'production', LOG_LEVEL: 'warn' });
    const out = vi.spyOn(process.stdout, 'write').mockReturnValue(true);
    const err = vi.spyOn(process.stderr, 'write').mockReturnValue(true);
    logger.log('hidden info');
    logger.warn('visible warning');
    const lines = [...out.mock.calls, ...err.mock.calls].map((c) => String(c[0]));
    out.mockRestore(); err.mockRestore();
    expect(lines.join('')).toContain('visible warning');
    expect(lines.join('')).not.toContain('hidden info');
    expect(lines.join('')).toMatch(/"level":"warn"/); // JSON en producción
  });
});
