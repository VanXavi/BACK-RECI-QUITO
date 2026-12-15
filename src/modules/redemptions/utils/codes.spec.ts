import { randomUUID } from 'node:crypto';
import { buildQrPayload, couponSignature, generateCouponCode, qrSignature, verifyQrPayload } from './codes.js';

const secret = 'a-test-secret-with-at-least-32-chars!!';

describe('generateCouponCode', () => {
  it('is 10 chars: 8 letters (no I/O) + 2 digits (no 0/1), uppercase', () => {
    for (let i = 0; i < 500; i++) {
      const code = generateCouponCode();
      expect(code).toHaveLength(10);
      expect(code.match(/[A-Z]/g)).toHaveLength(8);
      expect(code.match(/[0-9]/g)).toHaveLength(2);
      expect(code).toMatch(/^[A-HJ-NP-Z2-9]{10}$/);
    }
  });
  it('is effectively collision free and mixes digit positions', () => {
    const codes = Array.from({ length: 2000 }, generateCouponCode);
    expect(new Set(codes).size).toBe(2000);
    const digitPositions = new Set(codes.map((c) => c.split('').findIndex((ch) => /\d/.test(ch))));
    expect(digitPositions.size).toBeGreaterThan(3);
  });
});

describe('QR payload', () => {
  const id = 215;
  const uuid = randomUUID();

  it('has the documented shape and a 64-hex signature whose prefix is the payload hmac', () => {
    const payload = buildQrPayload(secret, id, uuid);
    expect(payload).toMatch(new RegExp(`^RQ-METRO\\|215\\|${uuid}\\|[0-9a-f]{12}$`));
    const sig = qrSignature(secret, id, uuid);
    expect(sig).toMatch(/^[0-9a-f]{64}$/);
    expect(payload.endsWith(sig.slice(0, 12))).toBe(true);
  });
  it('round-trips and rejects any tampering', () => {
    const payload = buildQrPayload(secret, id, uuid);
    expect(verifyQrPayload(secret, payload)).toEqual({ redemptionId: id, uniqueUuid: uuid });
    expect(verifyQrPayload('another-secret-another-secret-123456', payload)).toBeNull();
    expect(verifyQrPayload(secret, payload.replace('|215|', '|216|'))).toBeNull();
    expect(verifyQrPayload(secret, payload.replace(uuid, randomUUID()))).toBeNull();
    expect(verifyQrPayload(secret, payload.slice(0, -1) + (payload.endsWith('0') ? '1' : '0'))).toBeNull();
    for (const bad of ['', 'x|y', 'RQ-DEP|1|a|bbbbbbbbbbbb', 'RQ-METRO|abc|u|bbbbbbbbbbbb']) expect(verifyQrPayload(secret, bad)).toBeNull();
  });
  it('different redemptions give different payloads', () => {
    expect(buildQrPayload(secret, 1, uuid)).not.toBe(buildQrPayload(secret, 2, uuid));
  });
  it('coupon signature depends on id, uuid and code', () => {
    const base = couponSignature(secret, 1, uuid, 'ABCDEFGH23');
    expect(base).toMatch(/^[0-9a-f]{64}$/);
    expect(couponSignature(secret, 2, uuid, 'ABCDEFGH23')).not.toBe(base);
    expect(couponSignature(secret, 1, uuid, 'ABCDEFGH24')).not.toBe(base);
  });
});
