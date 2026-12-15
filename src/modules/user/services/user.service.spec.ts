import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { PasswordHasher, type TokenService } from '@nestjs/authentication';
import { UserService } from './user.service.js';

const hasher = new PasswordHasher({ logN: 10 });
const baseUser = (password: string) => ({
  id: 1, name: 'Ana', email: 'a@b.co', password, sector: null, pointsBalance: 10,
  totalKgRecovered: '12.50', totalContainersDiverted: 3, avatarUrl: null, isAdmin: null, createdAt: new Date(), updatedAt: new Date(),
});

function setup(updateResult: unknown = baseUser('h')) {
  const orderBy = vi.fn().mockResolvedValue([]);
  const db = { select: () => ({ from: () => ({ innerJoin: () => ({ where: () => ({ orderBy }) }) }) }) };
  const users = { update: vi.fn().mockResolvedValue(updateResult) };
  const tokens = { revokeAll: vi.fn() };
  return { users, tokens, service: new UserService(db as never, users as never, hasher, tokens as unknown as TokenService) };
}

describe('UserService (unit)', () => {
  it('maps numeric strings and computes the level', async () => {
    const { service } = setup();
    expect(await service.getProfile(baseUser('h'))).toMatchObject({
      totalKgRecovered: 12.5, level: { name: 'Brote' }, activeCouponsCount: 0,
    });
  });

  it('does not touch the password without new_password', async () => {
    const { service, users, tokens } = setup();
    await service.updateProfile(baseUser('h'), { name: 'Nuevo' });
    expect(users.update).toHaveBeenCalledWith(1, { name: 'Nuevo' });
    expect(tokens.revokeAll).not.toHaveBeenCalled();
  });

  it('rejects a wrong current password before writing anything', async () => {
    const { service, users } = setup();
    const user = baseUser(await hasher.hash('right-pass1'));
    await expect(
      service.updateProfile(user, { current_password: 'wrong', new_password: 'new-pass-12', new_password_confirmation: 'new-pass-12' }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(users.update).not.toHaveBeenCalled();
  });

  it('404 when the user vanished mid-update', async () => {
    const { service } = setup(null);
    await expect(service.updateProfile(baseUser('h'), { name: 'X' })).rejects.toBeInstanceOf(NotFoundException);
  });
});
