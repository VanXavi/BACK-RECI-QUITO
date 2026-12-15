import { randomUUID } from 'node:crypto';
import { ForbiddenException } from '@nestjs/common';
import { PasswordHasher, type TokenService } from '@nestjs/authentication';
import { UsersRepository } from '../../src/modules/auth/repositories/users.repository.js';
import { redemptions, rewards, users } from '../../src/core/database/schema/index.js';
import { UserService } from '../../src/modules/user/services/user.service.js';
import { createTestDb, uniqueEmail, type TestDb } from '../helpers/test-db.js';
import { eq } from 'drizzle-orm';

describe('UserService (integration, real SQL)', () => {
  let db: TestDb;
  let close: () => Promise<void>;
  let repo: UsersRepository;
  let service: UserService;
  const hasher = new PasswordHasher({ logN: 10 });
  const tokens = { revokeAll: vi.fn() };

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    repo = new UsersRepository(db);
    service = new UserService(db, repo, hasher, tokens as unknown as TokenService);
  });
  afterAll(async () => close());
  beforeEach(() => tokens.revokeAll.mockClear());

  const newUser = async (password = 'secret123') =>
    repo.create({ name: 'Ana', email: uniqueEmail(), password: await hasher.hash(password), sector: 'CENTRO' });

  it('profile of a new user: zeros, first level, no coupons', async () => {
    const profile = await service.getProfile(await newUser());
    expect(profile).toMatchObject({
      pointsBalance: 0, totalKgRecovered: 0, totalContainersDiverted: 0,
      level: { name: 'Semilla', nextAt: 10 }, activeCouponsCount: 0, activeCoupons: [],
    });
    expect(profile).not.toHaveProperty('password');
  });

  it('counts only ACTIVE redemptions, newest first, with reward data', async () => {
    const user = await newUser();
    const [reward] = await db.insert(rewards).values({
      brand: 'KFC Ecuador', title: 'Combo KFC', category: 'comida', pointsCost: 300, redemptionType: 'COUPON_CODE',
    }).returning();
    const base = { userId: user.id, rewardId: reward!.id, qrSignature: 's', pointsSpent: 300 };
    await db.insert(redemptions).values([
      { ...base, uniqueUuid: randomUUID(), couponCode: 'AAAAAAAA22', createdAt: new Date('2026-01-01') },
      { ...base, uniqueUuid: randomUUID(), couponCode: 'BBBBBBBB33', createdAt: new Date('2026-02-01') },
      { ...base, uniqueUuid: randomUUID(), couponCode: 'CCCCCCCC44', status: 'USED' },
    ]);
    await db.update(users).set({ totalKgRecovered: '52.50', pointsBalance: 40 }).where(eq(users.id, user.id));

    const profile = await service.getProfile((await repo.findById(user.id))!);

    expect(profile.activeCouponsCount).toBe(2);
    expect(profile.activeCoupons.map((c) => c.couponCode)).toEqual(['BBBBBBBB33', 'AAAAAAAA22']);
    expect(profile.activeCoupons[0]).toMatchObject({ brand: 'KFC Ecuador', redemptionType: 'COUPON_CODE' });
    expect(profile).toMatchObject({ pointsBalance: 40, totalKgRecovered: 52.5, level: { name: 'Árbol' } });
  });

  it('updates name and sector without touching sessions', async () => {
    const user = await newUser();
    const profile = await service.updateProfile(user, { name: 'Ana María', sector: null });
    expect(profile).toMatchObject({ name: 'Ana María', sector: null });
    expect(tokens.revokeAll).not.toHaveBeenCalled();
  });

  it('changes the password (hashed) and revokes every session', async () => {
    const user = await newUser('old-secret1');
    await service.updateProfile(user, {
      current_password: 'old-secret1', new_password: 'new-secret1', new_password_confirmation: 'new-secret1',
    });
    const stored = (await repo.findById(user.id))!.password;
    expect(await hasher.verify('new-secret1', stored)).toBe(true);
    expect(await hasher.verify('old-secret1', stored)).toBe(false);
    expect(tokens.revokeAll).toHaveBeenCalledWith(String(user.id));
  });

  it('rejects a wrong current password and changes nothing', async () => {
    const user = await newUser('old-secret1');
    await expect(
      service.updateProfile(user, {
        name: 'Hacked', current_password: 'nope-nope1', new_password: 'new-secret1', new_password_confirmation: 'new-secret1',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    const after = (await repo.findById(user.id))!;
    expect(after.name).toBe('Ana');
    expect(await hasher.verify('old-secret1', after.password)).toBe(true);
    expect(tokens.revokeAll).not.toHaveBeenCalled();
  });
});
