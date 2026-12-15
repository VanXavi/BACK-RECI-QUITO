import { BadRequestException, ConflictException, HttpException, Logger, type ArgumentsHost } from '@nestjs/common';
import { HttpExceptionFilter } from './http-exception.filter.js';

function run(exception: unknown) {
  const send = vi.fn();
  const status = vi.fn().mockReturnValue({ send });
  const host = {
    switchToHttp: () => ({ getResponse: () => ({ status }), getRequest: () => ({ url: '/api/v1/x?token=secret', method: 'GET', id: 'req-9' }) }),
  } as unknown as ArgumentsHost;
  new HttpExceptionFilter().catch(exception, host);
  return { status: status.mock.calls[0]![0] as number, body: send.mock.calls[0]![0] };
}

describe('HttpExceptionFilter', () => {
  const logError = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  beforeEach(() => logError.mockClear());

  it('formats HttpExceptions with success:false, path and timestamp', () => {
    const { status, body } = run(new ConflictException('Email already registered'));
    expect(status).toBe(409);
    expect(body).toMatchObject({
      success: false, statusCode: 409, error: 'Conflict', message: 'Email already registered', path: '/api/v1/x',
    });
    expect(new Date(body.timestamp).toString()).not.toBe('Invalid Date');
  });

  it('keeps array messages (validation)', () => {
    const { body } = run(new BadRequestException({ message: ['a: bad', 'b: bad'] }));
    expect(body.message).toEqual(['a: bad', 'b: bad']);
  });

  it('falls back to the error field and to string responses', () => {
    expect(run(new HttpException({ error: 'Custom' }, 418)).body.message).toBe('Custom');
    expect(run(new HttpException('plain', 400)).body.message).toBe('plain');
  });

  it('includes the request id and logs the stack only for 5xx, never the query string', () => {
    expect(run(new ConflictException('x')).body.request_id).toBe('req-9');
    expect(logError).not.toHaveBeenCalled();
    run(new Error('db down'));
    expect(logError).toHaveBeenCalledTimes(1);
    const [message, stack] = logError.mock.calls[0]!;
    expect(message).toBe('Unhandled error on GET /api/v1/x id=req-9');
    expect(String(stack)).toContain('db down');
    expect(String(message)).not.toContain('secret');
  });

  it('hides internals of unknown errors behind a generic 500', () => {
    const { status, body } = run(new Error('secret db password leaked'));
    expect(status).toBe(500);
    expect(body).toMatchObject({ success: false, error: 'Internal Server Error', message: 'Internal server error' });
    expect(JSON.stringify(body)).not.toContain('secret');
  });

  it('labels 422 and 429', () => {
    expect(run(new HttpException('x', 422)).body.error).toBe('Unprocessable Entity');
    expect(run(new HttpException('x', 429)).body.error).toBe('Too Many Requests');
  });
});
