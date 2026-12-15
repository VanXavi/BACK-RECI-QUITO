import { UsersRepository } from '../../src/modules/auth/repositories/users.repository.js';
import { createTestDb, uniqueEmail, type TestDb } from '../helpers/test-db.js';

describe('UsersRepository (integration, real SQL)', () => {
  let db: TestDb;
  let close: () => Promise<void>;
  let repo: UsersRepository;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    repo = new UsersRepository(db);
  });
  afterAll(async () => close());

  it('creates a user with schema defaults', async () => {
    const email = uniqueEmail();
    const user = await repo.create({ name: 'Ana', email, password: 'hash', sector: 'CENTRO' });
    expect(user).toMatchObject({
      name: 'Ana', email, sector: 'CENTRO', pointsBalance: 0,
      totalKgRecovered: '0.00', totalContainersDiverted: 0, avatarUrl: null,
    });
    expect(user.id).toBeGreaterThan(0);
  });

  it('finds by id and by email, and returns null when missing', async () => {
    const email = uniqueEmail();
    const user = await repo.create({ name: 'Luis', email, password: 'hash' });
    expect((await repo.findById(user.id))?.email).toBe(email);
    expect((await repo.findByEmail(email))?.id).toBe(user.id);
    expect(await repo.findById(999_999)).toBeNull();
    expect(await repo.findByEmail('nobody@test.local')).toBeNull();
  });

  it('enforces unique email at the database level', async () => {
    const email = uniqueEmail();
    await repo.create({ name: 'A', email, password: 'h' });
    const error = await repo.create({ name: 'B', email, password: 'h' }).catch((e: unknown) => e);
    const code = (error as { code?: string; cause?: { code?: string } }).code
      ?? (error as { cause?: { code?: string } }).cause?.code;
    expect(code).toBe('23505');
  });

  it('updates fields and bumps updated_at', async () => {
    const user = await repo.create({ name: 'Old', email: uniqueEmail(), password: 'h' });
    await new Promise((r) => setTimeout(r, 5));
    const updated = await repo.update(user.id, { name: 'New', sector: 'SUR' });
    expect(updated).toMatchObject({ name: 'New', sector: 'SUR' });
    expect(updated!.updatedAt.getTime()).toBeGreaterThan(user.updatedAt.getTime());
    expect(await repo.update(999_999, { name: 'x' })).toBeNull();
  });
});
