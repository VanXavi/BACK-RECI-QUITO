import { ConflictException, UnauthorizedException } from '@nestjs/common';
import { PasswordHasher, type TokenService } from '@nestjs/authentication';
import { AuthService } from './auth.service.js';
import type { UserRow, UsersRepository } from '../repositories/users.repository.js';

const hasher = new PasswordHasher({ logN: 10 });

function makeUser(password: string): UserRow {
  return {
    id: 1, name: 'Ana', email: 'ana@mail.com', password, sector: null, pointsBalance: 0,
    totalKgRecovered: '0.00', totalContainersDiverted: 0, avatarUrl: null, isAdmin: null,
    createdAt: new Date(), updatedAt: new Date(),
  };
}

function setup(existing: UserRow | null) {
  const users = {
    findByEmail: vi.fn().mockResolvedValue(existing),
    create: vi.fn(async (d) => makeUser(d.password)),
    update: vi.fn(),
  };
  const tokens = {
    issue: vi.fn().mockResolvedValue({ accessToken: 'a', refreshToken: 'r', expiresIn: 900 }),
    revoke: vi.fn(),
    revokeAll: vi.fn(),
  };
  const service = new AuthService(
    users as unknown as UsersRepository, hasher, tokens as unknown as TokenService,
  );
  return { users, tokens, service };
}

describe('AuthService', () => {
  it('registers with hashed password and returns tokens without password', async () => {
    const { service, users } = setup(null);
    const res = await service.register({ name: 'Ana', email: 'ana@mail.com', password: 'secret123', password_confirmation: 'secret123' });
    expect(users.create.mock.calls[0]![0].password).not.toBe('secret123');
    expect(res).toMatchObject({ accessToken: 'a', refreshToken: 'r', tokenType: 'Bearer', user: { email: 'ana@mail.com', pointsBalance: 0 } });
    expect(res.user).not.toHaveProperty('password');
  });

  it('rejects duplicate email with 409', async () => {
    const { service } = setup(makeUser('x'));
    await expect(
      service.register({ name: 'Ana', email: 'ana@mail.com', password: 'secret123', password_confirmation: 'secret123' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('logs in with valid credentials', async () => {
    const { service } = setup(makeUser(await hasher.hash('secret123')));
    await expect(service.login({ email: 'ana@mail.com', password: 'secret123' })).resolves.toMatchObject({
      accessToken: 'a',
    });
  });

  it('rejects wrong password and unknown user with 401', async () => {
    const wrong = setup(makeUser(await hasher.hash('secret123')));
    await expect(wrong.service.login({ email: 'ana@mail.com', password: 'nope' })).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    const unknown = setup(null);
    await expect(unknown.service.login({ email: 'x@mail.com', password: 'secret123' })).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('logout revokes the given refresh token, or every session without one', async () => {
    const { service, tokens } = setup(null);
    await service.logout(1, 'rt');
    expect(tokens.revoke).toHaveBeenCalledWith('rt');
    await service.logout(1);
    expect(tokens.revokeAll).toHaveBeenCalledWith('1');
  });
});
