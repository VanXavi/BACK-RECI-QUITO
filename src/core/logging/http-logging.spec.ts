import { Logger } from '@nestjs/common';
import type { FastifyInstance } from 'fastify';
import { formatAccessLine, registerHttpLogging } from './http-logging.js';

describe('formatAccessLine', () => {
  const base = { method: 'GET', url: '/api/v1/recycling/stations?lat=-0.18&lng=-78.4', id: 'abc-123' };
  it('has method, path without query, status, duration, caller and request id', () => {
    expect(formatAccessLine({ ...base, user: { id: 7 } }, 200, 12.4)).toBe('GET /api/v1/recycling/stations 200 12ms user=7 id=abc-123');
  });
  it('labels anonymous and validator callers', () => {
    expect(formatAccessLine(base, 401, 1)).toContain(' anonymous ');
    expect(formatAccessLine({ ...base, user: { validator: true } }, 200, 1)).toContain(' validator ');
  });
});

describe('registerHttpLogging', () => {
  const log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  const warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  const error = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  beforeEach(() => vi.clearAllMocks());

  const hooks: Record<string, (...a: never[]) => void> = {};
  registerHttpLogging({ addHook: (name: string, fn: never) => { hooks[name] = fn; } } as unknown as FastifyInstance);
  const respond = (statusCode: number) => {
    const done = vi.fn();
    hooks.onResponse!({ method: 'POST', url: '/x', id: 'i' } as never, { statusCode, elapsedTime: 3 } as never, done as never);
    expect(done).toHaveBeenCalled();
  };

  it('sets x-request-id on every response', () => {
    const header = vi.fn(); const done = vi.fn();
    hooks.onRequest!({ id: 'rid-1' } as never, { header } as never, done as never);
    expect(header).toHaveBeenCalledWith('x-request-id', 'rid-1');
    expect(done).toHaveBeenCalled();
  });
  it('does not log panel (/admin) requests by default', () => {
    const done = vi.fn();
    hooks.onResponse!({ method: 'GET', url: '/admin/assets/app.js', id: 'i' } as never, { statusCode: 200, elapsedTime: 1 } as never, done as never);
    hooks.onResponse!({ method: 'GET', url: '/admin', id: 'i' } as never, { statusCode: 404, elapsedTime: 1 } as never, done as never);
    expect(done).toHaveBeenCalledTimes(2);
    expect(log).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });
  it('still logs the admin API (/api/v1/admin) and look-alike paths in HTTP', () => {
    const done = vi.fn();
    for (const url of ['/api/v1/admin/me', '/administrator']) hooks.onResponse!({ method: 'GET', url, id: 'i' } as never, { statusCode: 200, elapsedTime: 1 } as never, done as never);
    expect(log).toHaveBeenCalledTimes(2);
  });
  it('maps status to level: 2xx log, 4xx warn, 5xx error', () => {
    respond(201); respond(404); respond(503);
    expect(log).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledTimes(1);
  });
});

describe('registerHttpLogging with ADMIN_HTTP_LOG', () => {
  it('sends panel requests to the ADMIN-HTTP logger, never to HTTP', () => {
    const contexts: string[] = [];
    const spy = vi.spyOn(Logger.prototype, 'log').mockImplementation(function (this: { context?: string }) { contexts.push(this.context ?? ''); });
    const hooks: Record<string, (...a: never[]) => void> = {};
    registerHttpLogging({ addHook: (name: string, fn: never) => { hooks[name] = fn; } } as unknown as FastifyInstance, { adminHttp: true });
    const done = vi.fn();
    hooks.onResponse!({ method: 'GET', url: '/admin/assets/app.js?v=1', id: 'i' } as never, { statusCode: 200, elapsedTime: 1 } as never, done as never);
    hooks.onResponse!({ method: 'GET', url: '/api/v1/auth/login', id: 'i' } as never, { statusCode: 200, elapsedTime: 1 } as never, done as never);
    expect(contexts).toEqual(['ADMIN-HTTP', 'HTTP']);
    spy.mockRestore();
  });
});
