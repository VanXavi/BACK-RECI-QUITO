import { ForbiddenException, type ExecutionContext } from '@nestjs/common';
import { AdminGuard } from './admin.guard.js';

const ctx = (user: unknown) =>
  ({ switchToHttp: () => ({ getRequest: () => ({ user }) }) }) as unknown as ExecutionContext;

describe('AdminGuard', () => {
  const guard = new AdminGuard();
  it('allows is_admin = true', () => expect(guard.canActivate(ctx({ id: 1, isAdmin: true }))).toBe(true));
  it.each([[null], [false], [undefined]])('rejects isAdmin = %s with 403', (isAdmin) => {
    expect(() => guard.canActivate(ctx({ id: 1, isAdmin }))).toThrow(ForbiddenException);
  });
  it('rejects when there is no user', () => {
    expect(() => guard.canActivate(ctx(undefined))).toThrow(ForbiddenException);
  });
});
