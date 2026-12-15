import { PasswordHasher } from '@nestjs/authentication';
import { eq } from 'drizzle-orm';
import { resetEnvCache } from '../../src/core/config/env.js';
import { users } from '../../src/core/database/schema/index.js';
import { AdminProvisioningService } from '../../src/modules/admin/services/admin-provisioning.service.js';
import { createTestDb, uniqueEmail, type TestDb } from '../helpers/test-db.js';

const PASSWORD = 'Password12345!';

describe('AdminProvisioningService (integration, real SQL)', () => {
  let db: TestDb;
  let close: () => Promise<void>;
  const hasher = new PasswordHasher({ logN: 10 });
  const tokens = { revokeAll: vi.fn(async () => undefined) };
  const original = { ...process.env };
  let service: AdminProvisioningService;

  const configure = (emails: string[], password: string | undefined = PASSWORD) => {
    process.env.ADMIN_EMAILS = emails.join(',');
    if (password) process.env.ADMIN_PASSWORD = password; else delete process.env.ADMIN_PASSWORD;
    resetEnvCache();
  };
  const find = async (email: string) => (await db.select().from(users).where(eq(users.email, email)))[0];

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    service = new AdminProvisioningService(db, hasher, tokens as never);
  });
  afterAll(async () => close());
  // La base se comparte entre casos: cada uno parte sin administradores.
  beforeEach(async () => {
    tokens.revokeAll.mockClear();
    await db.update(users).set({ isAdmin: null });
  });
  afterEach(() => { process.env = { ...original }; resetEnvCache(); });

  it('creates missing admins with the shared password and is_admin = true', async () => {
    const a = uniqueEmail('admin'); const b = uniqueEmail('admin');
    configure([a, b]);
    const r = await service.sync();
    expect(r).toMatchObject({ created: 2, promoted: 0, passwordsReset: 0 });
    for (const email of [a, b]) {
      const u = (await find(email))!;
      expect(u.isAdmin).toBe(true);
      expect(await hasher.verify(PASSWORD, u.password)).toBe(true);
    }
  });

  it('is idempotent: a second run changes nothing, not even the hash', async () => {
    const email = uniqueEmail('admin');
    configure([email]);
    await service.sync();
    const before = (await find(email))!;
    const r = await service.sync();
    expect(r).toEqual({ created: 0, promoted: 0, passwordsReset: 0, demoted: 0 });
    expect((await find(email))!.password).toBe(before.password);
  });

  it('promotes an existing normal user, keeping their data, and resets the password', async () => {
    const email = uniqueEmail('normal');
    await db.insert(users).values({ name: 'Ana', email, password: await hasher.hash('other-password'), pointsBalance: 55 });
    expect((await find(email))!.isAdmin).toBeNull();
    configure([email]);
    const r = await service.sync();
    expect(r).toMatchObject({ created: 0, promoted: 1, passwordsReset: 1 });
    const u = (await find(email))!;
    expect(u).toMatchObject({ name: 'Ana', pointsBalance: 55, isAdmin: true });
    expect(await hasher.verify(PASSWORD, u.password)).toBe(true);
  });

  it('resets the password when ADMIN_PASSWORD changes', async () => {
    const email = uniqueEmail('admin');
    configure([email]);
    await service.sync();
    configure([email], 'Another-Password-1');
    expect((await service.sync()).passwordsReset).toBe(1);
    expect(await hasher.verify('Another-Password-1', (await find(email))!.password)).toBe(true);
  });

  it('removes the role (back to null) and revokes sessions for emails no longer listed, keeping the account', async () => {
    const keep = uniqueEmail('keep'); const drop = uniqueEmail('drop');
    configure([keep, drop]);
    await service.sync();
    const dropId = (await find(drop))!.id;
    configure([keep]);
    const r = await service.sync();
    expect(r.demoted).toBe(1);
    expect(await find(drop)).toMatchObject({ isAdmin: null, email: drop });
    expect((await find(keep))!.isAdmin).toBe(true);
    expect(tokens.revokeAll).toHaveBeenCalledWith(String(dropId));
    expect(tokens.revokeAll).toHaveBeenCalledTimes(1);
  });

  it('an empty list creates nothing and demotes any previous admin', async () => {
    const email = uniqueEmail('admin');
    configure([email]);
    await service.sync();
    configure([], undefined);
    const r = await service.sync();
    expect(r).toMatchObject({ created: 0, promoted: 0, demoted: 1 });
    expect((await find(email))!.isAdmin).toBeNull();
  });

  it('never touches regular users when there is nothing to do', async () => {
    const email = uniqueEmail('normal');
    await db.insert(users).values({ name: 'Luis', email, password: 'hash' });
    configure([], undefined);
    await service.sync();
    expect(await find(email)).toMatchObject({ isAdmin: null, password: 'hash' });
  });
});
