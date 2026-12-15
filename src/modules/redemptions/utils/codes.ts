import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';

/** Sin `I` ni `O` (se confunden con 1 y 0). */
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
/** Sin `0` ni `1`. */
const DIGITS = '23456789';
const QR_PREFIX = 'RQ-METRO';
const QR_HMAC_LEN = 12;

const pick = (alphabet: string) => alphabet[randomInt(alphabet.length)]!;

/** Cupón de 10 caracteres: 8 letras mayúsculas + 2 números (sin 0,1,O,I), en posiciones aleatorias. Ej. `KQT8MXB4RZ`. */
export function generateCouponCode(): string {
  const chars = [...Array.from({ length: 8 }, () => pick(LETTERS)), ...Array.from({ length: 2 }, () => pick(DIGITS))];
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }
  return chars.join('');
}

const hmac = (secret: string, data: string) => createHmac('sha256', secret).update(data).digest('hex');

/** Firma completa (64 hex) de un boleto QR: se guarda en `qr_signature`. */
export function qrSignature(secret: string, redemptionId: number, uniqueUuid: string): string {
  return hmac(secret, `${QR_PREFIX}|${redemptionId}|${uniqueUuid}`);
}

/** Payload que lee la app: `RQ-METRO|{redemption_id}|{unique_uuid}|{hmac_12_chars}`. */
export function buildQrPayload(secret: string, redemptionId: number, uniqueUuid: string): string {
  return `${QR_PREFIX}|${redemptionId}|${uniqueUuid}|${qrSignature(secret, redemptionId, uniqueUuid).slice(0, QR_HMAC_LEN)}`;
}

export type ParsedQr = { redemptionId: number; uniqueUuid: string };

/** Verifica formato y firma del payload; `null` si es falso o fue alterado. */
export function verifyQrPayload(secret: string, payload: string): ParsedQr | null {
  const parts = payload.split('|');
  if (parts.length !== 4 || parts[0] !== QR_PREFIX) return null;
  const [, id, uuid, mac] = parts as [string, string, string, string];
  const redemptionId = Number(id);
  if (!Number.isInteger(redemptionId) || redemptionId <= 0 || mac.length !== QR_HMAC_LEN) return null;
  const expected = Buffer.from(qrSignature(secret, redemptionId, uuid).slice(0, QR_HMAC_LEN));
  const given = Buffer.from(mac);
  return given.length === expected.length && timingSafeEqual(given, expected) ? { redemptionId, uniqueUuid: uuid } : null;
}

/** Firma (64 hex) de un cupón alfanumérico. */
export function couponSignature(secret: string, redemptionId: number, uniqueUuid: string, code: string): string {
  return hmac(secret, `COUPON|${redemptionId}|${uniqueUuid}|${code}`);
}
