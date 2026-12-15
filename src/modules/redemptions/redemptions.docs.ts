import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiHeader, ApiOperation, ApiParam, ApiQuery } from '@nestjs/swagger';
import {
  ApiErrorEnvelope, ApiOkEnvelope, ApiUnauthorized, ApiValidationError, ApiZodBody,
} from '../../core/docs/openapi.helpers.js';
import { redeemSchema } from './schemas/redemptions.schemas.js';

const redemption = {
  id: 215, unique_uuid: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
  reward: {
    id: 1, brand: 'Metro de Quito', title: '1 Viaje en el Metro de Quito', category: 'transporte',
    redemption_type: 'QR_TICKET', logo_url: null, terms: 'Válido en las 15 estaciones del Metro de Quito.',
  },
  qr_payload: 'RQ-METRO|215|9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d|8f94a1c2e7b0', coupon_code: null,
  status: 'ACTIVE', points_spent: 80, used_at: null, expires_at: null, created_at: '2026-12-15T14:51:02.488Z',
};
const coupon = {
  ...redemption, id: 216, unique_uuid: '3f1c9a52-7d0e-4c1b-8a64-5e2b9d7c0a13',
  reward: { ...redemption.reward, id: 2, brand: 'Kobe Sushi & Rolls', title: 'Descuento en Combo 50 Bocados Sushi', category: 'comida', redemption_type: 'COUPON_CODE' },
  qr_payload: null, coupon_code: 'KQT8MXB4RZ', points_spent: 150,
};
const path = '/api/v1/redemptions';

export const RedemptionsDocs = {
  redeem: () => applyDecorators(
    ApiBearerAuth('bearer'),
    ApiOperation({
      summary: 'Canjear una recompensa',
      description:
        'Descuenta `points_cost` del saldo y crea un canje **nuevo e irrepetible**. La misma recompensa se puede canjear **N veces** mientras alcance el saldo: ' +
        'cada canje es una fila independiente con su propio UUID, así dos o tres cupones activos nunca se pisan.\n\n' +
        '- **`QR_TICKET`** (Metro de Quito): devuelve `qr_payload` = `RQ-METRO|{redemption_id}|{unique_uuid}|{hmac_12}` (UUID v4 + firma HMAC-SHA256); `coupon_code` es `null`.\n' +
        '- **`COUPON_CODE`** (KFC, Kobe, Multicines): devuelve `coupon_code` de 10 caracteres (8 letras + 2 números, sin `0`, `1`, `O`, `I`), único en base de datos; `qr_payload` es `null`.\n\n' +
        'Es **transaccional con bloqueo del usuario**: pulsar «Canjear» dos veces seguidas nunca gasta puntos inexistentes ni genera el mismo código. ' +
        'También asienta `SPEND_REDEMPTION` (monto negativo) en el historial de PUNTOS.\n\n' +
        '**Reintentos seguros:** envía la cabecera opcional `Idempotency-Key` (8-64 caracteres, p. ej. un UUID generado al pulsar el botón). ' +
        'Si la red falla y la app reintenta con la misma clave, recibe **el mismo canje** sin gastar PUNTOS otra vez; la misma clave con otra recompensa responde 422. ' +
        'Sin cabecera, cada llamada es un canje nuevo. Las claves se conservan 24 h.\n\n' +
        'Cada canje **caduca a los 30 días** (`expires_at`; configurable): pasada la fecha ya no se puede validar y los PUNTOS no se devuelven.',
    }),
    ApiHeader({ name: 'Idempotency-Key', required: false, description: 'Clave de reintento (8-64 caracteres: letras, números, `.`, `_`, `-`).', example: '6f0c1f3e-52a1-4c7e-9a64-0b8f1b2d7a10' }),
    ApiZodBody(redeemSchema, { reward_id: 1 }),
    ApiOkEnvelope(201, 'Canje creado.', {
      redemption_id: 215, unique_uuid: redemption.unique_uuid, reward_title: '1 Viaje en el Metro de Quito',
      redemption_type: 'QR_TICKET', qr_payload: redemption.qr_payload, coupon_code: null, status: 'ACTIVE',
      points_spent: 80, new_points_balance: 160,
    }),
    ApiErrorEnvelope(404, 'La recompensa no existe o está inactiva.', 'Reward not found', path),
    ApiErrorEnvelope(422, 'Saldo insuficiente o cuerpo mal formado.', 'Insufficient points: you have 40 and this reward costs 80', path),
    ApiValidationError(path, ['reward_id: Invalid input: expected number, received undefined']),
    ApiUnauthorized(path),
  ),

  list: () => applyDecorators(
    ApiBearerAuth('bearer'),
    ApiOperation({
      summary: 'Mis cupones y boletos QR',
      description:
        'Canjes del usuario, más recientes primero. `status` (`ACTIVE`, `USED`, `EXPIRED`) y `reward_id` filtran; combinados sirven para navegar entre varios cupones activos de la misma marca dentro del modal.',
    }),
    ApiQuery({ name: 'status', required: false, enum: ['ACTIVE', 'USED', 'EXPIRED'] }),
    ApiQuery({ name: 'reward_id', required: false, type: Number, example: 2 }),
    ApiOkEnvelope(200, 'Canjes del usuario.', [coupon, redemption]),
    ApiValidationError(path, ['status: Invalid option: expected one of "ACTIVE"|"USED"|"EXPIRED"']),
    ApiUnauthorized(path),
  ),

  get: () => applyDecorators(
    ApiBearerAuth('bearer'),
    ApiOperation({
      summary: 'Ver un cupón o QR',
      description: 'Un canje propio para mostrarlo en pantalla completa o copiar el código de 10 caracteres al portapapeles. Un canje de otro usuario responde 404.',
    }),
    ApiParam({ name: 'id', type: Number, example: 215 }),
    ApiOkEnvelope(200, 'Canje.', redemption),
    ApiErrorEnvelope(404, 'No existe o no es del usuario.', 'Redemption not found', `${path}/999`),
    ApiUnauthorized(`${path}/215`),
  ),

  markUsed: () => applyDecorators(
    ApiBearerAuth('bearer'),
    ApiHeader({
      name: 'X-Validator-Key', required: false,
      description: 'Alternativa al Bearer para el **validador** externo (torniquete, comercio): permite marcar el canje de cualquier usuario. Solo vale en este endpoint y requiere `VALIDATOR_API_KEY` en el servidor.',
    }),
    ApiOperation({
      summary: 'Marcar un canje como usado',
      description:
        'Consume el cupón o QR (`status = USED`, `used_at = now()`). Solo un canje `ACTIVE` puede consumirse: el cambio es **atómico**, así que si dos validadores escanean a la vez uno recibe 200 y el otro **409 Conflict**; ' +
        'reusar un QR o cupón también da 409. El **dueño** (Bearer) solo puede marcar los suyos; el **validador** (`X-Validator-Key`) cualquiera.',
    }),
    ApiParam({ name: 'id', type: Number, example: 215 }),
    ApiOkEnvelope(200, 'Canje consumido.', { ...redemption, status: 'USED', used_at: '2026-12-15T15:02:11.120Z' }),
    ApiErrorEnvelope(404, 'No existe (o no es del usuario que llama).', 'Redemption not found', `${path}/999/mark-used`),
    ApiErrorEnvelope(409, 'Ya fue usado, expiró o no está activo.', 'Redemption already used at 2026-12-15T15:02:11.120Z', `${path}/215/mark-used`),
    ApiUnauthorized(`${path}/215/mark-used`),
  ),
};
