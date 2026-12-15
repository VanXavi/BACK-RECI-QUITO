import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const PREFIX = 'RQ-DEP';
const HMAC_LEN = 12;

function sign(secret: string, stationCode: string, nonce: string): string {
  return createHmac('sha256', secret).update(`${PREFIX}|${stationCode}|${nonce}`).digest('hex').slice(0, HMAC_LEN);
}

/** Token que una máquina recicladora muestra como QR: `RQ-DEP|{station_code}|{nonce}|{hmac_12}`. */
export function issueSessionToken(secret: string, stationCode: string, nonce = randomBytes(8).toString('hex')): string {
  return `${PREFIX}|${stationCode}|${nonce}|${sign(secret, stationCode, nonce)}`;
}

export type ParsedSessionToken = { stationCode: string; nonce: string };

/** Devuelve la estación del token si el formato y la firma son válidos; si no, `null`. */
export function verifySessionToken(secret: string, token: string): ParsedSessionToken | null {
  const parts = token.split('|');
  if (parts.length !== 4 || parts[0] !== PREFIX) return null;
  const [, stationCode, nonce, mac] = parts as [string, string, string, string];
  if (!stationCode || !/^[A-Za-z0-9]{8,64}$/.test(nonce) || mac.length !== HMAC_LEN) return null;
  const expected = Buffer.from(sign(secret, stationCode, nonce));
  const given = Buffer.from(mac);
  return given.length === expected.length && timingSafeEqual(given, expected) ? { stationCode, nonce } : null;
}
