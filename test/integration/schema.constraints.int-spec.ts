import { randomUUID } from 'node:crypto';
import { deliveries, recyclingStations, redemptions, rewards, users } from '../../src/core/database/schema/index.js';
import { UsersRepository } from '../../src/modules/auth/repositories/users.repository.js';
import { createTestDb, uniqueEmail, type TestDb } from '../helpers/test-db.js';

const codeOf = (e: unknown) =>
  (e as { code?: string }).code ?? (e as { cause?: { code?: string } }).cause?.code;

describe('Schema constraints from Backend_Especificaciones.md (integration)', () => {
  let db: TestDb;
  let close: () => Promise<void>;
  let userId: number;
  let stationId: number;
  let rewardId: number;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    userId = (await new UsersRepository(db).create({ name: 'U', email: uniqueEmail(), password: 'h' })).id;
    [{ id: stationId }] = await db.insert(recyclingStations).values({
      code: 'ST-T1', name: 'Test', zone: 'NORTE', address: 'x', latitude: '-0.1589200', longitude: '-78.4856100',
    }).returning({ id: recyclingStations.id });
    [{ id: rewardId }] = await db.insert(rewards).values({
      brand: 'Kobe', title: 'Combo', category: 'comida', pointsCost: 150, originalPrice: '24.00',
      promoPrice: '12.00', redemptionType: 'COUPON_CODE',
    }).returning({ id: rewards.id });
  });
  afterAll(async () => close());

  const delivery = (token: string) => ({
    userId, stationId, qrSessionToken: token, totalWeightKg: '1.00', containersDiverted: 40, pointsEarned: 10,
  });
  const redemption = (over: Partial<typeof redemptions.$inferInsert> = {}) => ({
    userId, rewardId, uniqueUuid: randomUUID(), qrSignature: 'sig', pointsSpent: 150, ...over,
  });

  it('stores promo_price next to original_price', async () => {
    const [row] = await db.select().from(rewards);
    expect(row).toMatchObject({ originalPrice: '24.00', promoPrice: '12.00', isActive: true });
  });

  it('rejects a reused qr_session_token', async () => {
    await db.insert(deliveries).values(delivery('QR-1'));
    expect(codeOf(await db.insert(deliveries).values(delivery('QR-1')).catch((e) => e))).toBe('23505');
  });

  it('allows many redemptions of the same reward with distinct uuids', async () => {
    await db.insert(redemptions).values([redemption(), redemption(), redemption()]);
    const rows = await db.select().from(redemptions);
    expect(rows.length).toBeGreaterThanOrEqual(3);
    expect(rows.every((r) => r.status === 'ACTIVE')).toBe(true);
  });

  it('rejects duplicate unique_uuid and duplicate coupon_code', async () => {
    const id = randomUUID();
    await db.insert(redemptions).values(redemption({ uniqueUuid: id, couponCode: 'KOBEQT84MX' }));
    expect(codeOf(await db.insert(redemptions).values(redemption({ uniqueUuid: id })).catch((e) => e))).toBe('23505');
    expect(
      codeOf(await db.insert(redemptions).values(redemption({ couponCode: 'KOBEQT84MX' })).catch((e) => e)),
    ).toBe('23505');
  });

  it('rejects deleting a user that has deliveries (restrict)', async () => {
    // 23001 = restrict_violation (ON DELETE RESTRICT), 23503 = foreign_key_violation
    expect(['23001', '23503']).toContain(codeOf(await db.delete(users).catch((e) => e)));
  });
});
