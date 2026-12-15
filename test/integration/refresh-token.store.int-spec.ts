import type { AuthenticationStorage, RefreshTokenRecord } from '@nestjs/authentication';
import { DrizzleRefreshTokenStore } from '../../src/modules/auth/stores/drizzle-refresh-token.store.js';
import { UsersRepository } from '../../src/modules/auth/repositories/users.repository.js';
import { createTestDb, uniqueEmail, type TestDb } from '../helpers/test-db.js';

describe('DrizzleRefreshTokenStore (integration, real SQL)', () => {
  let db: TestDb;
  let close: () => Promise<void>;
  let store: DrizzleRefreshTokenStore;
  let userId: string;
  let seq = 0;

  const record = (over: Partial<RefreshTokenRecord> = {}): RefreshTokenRecord => {
    seq += 1;
    const now = new Date();
    return {
      id: `tok-${seq}`, familyId: `fam-${seq}`, userId,
      createdAt: now,
      expiresAt: new Date(now.getTime() + 60_000),
      familyExpiresAt: new Date(now.getTime() + 120_000),
      ...over,
    };
  };

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    const registerSource = vi.fn();
    store = new DrizzleRefreshTokenStore(db, { registerSource } as unknown as AuthenticationStorage);
    expect(registerSource).toHaveBeenCalledWith({ refreshTokens: store });
    const user = await new UsersRepository(db).create({ name: 'U', email: uniqueEmail(), password: 'h' });
    userId = String(user.id);
  });
  afterAll(async () => close());

  it('round-trips a record, including claims', async () => {
    const rec = record({ claims: { amr: ['pwd'] } });
    await store.saveRefreshToken(rec);
    const got = await store.getRefreshToken(rec.id);
    expect(got).toMatchObject({ id: rec.id, familyId: rec.familyId, userId, claims: { amr: ['pwd'] } });
    expect(got?.usedAt).toBeUndefined();
    expect(got?.expiresAt.getTime()).toBe(rec.expiresAt.getTime());
    expect(await store.getRefreshToken('missing')).toBeUndefined();
  });

  it('marks a token used exactly once, even under concurrency', async () => {
    const rec = record();
    await store.saveRefreshToken(rec);
    const results = await Promise.all(
      Array.from({ length: 5 }, () => store.markRefreshTokenUsed(rec.id, new Date())),
    );
    expect(results.filter(Boolean)).toHaveLength(1);
    expect((await store.getRefreshToken(rec.id))?.usedAt).toBeInstanceOf(Date);
    expect(await store.markRefreshTokenUsed('missing', new Date())).toBe(false);
  });

  it('revokes a family idempotently', async () => {
    const rec = record();
    await store.saveRefreshToken(rec);
    expect(await store.isRefreshTokenFamilyRevoked(rec.familyId)).toBe(false);
    await store.revokeRefreshTokenFamily(rec.familyId);
    await store.revokeRefreshTokenFamily(rec.familyId);
    expect(await store.isRefreshTokenFamilyRevoked(rec.familyId)).toBe(true);
  });

  it('revokes every family of a user and leaves other users alone', async () => {
    const other = await new UsersRepository(db).create({ name: 'O', email: uniqueEmail(), password: 'h' });
    const mine1 = record(); const mine2 = record(); const theirs = record({ userId: String(other.id) });
    await Promise.all([mine1, mine2, theirs].map((r) => store.saveRefreshToken(r)));

    await store.revokeUserRefreshTokens(userId);

    expect(await store.isRefreshTokenFamilyRevoked(mine1.familyId)).toBe(true);
    expect(await store.isRefreshTokenFamilyRevoked(mine2.familyId)).toBe(true);
    expect(await store.isRefreshTokenFamilyRevoked(theirs.familyId)).toBe(false);
  });

  it('is a no-op for a user without tokens', async () => {
    const lonely = await new UsersRepository(db).create({ name: 'L', email: uniqueEmail(), password: 'h' });
    await expect(store.revokeUserRefreshTokens(String(lonely.id))).resolves.toBeUndefined();
  });
});
