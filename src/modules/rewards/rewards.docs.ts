import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery } from '@nestjs/swagger';
import { ApiErrorEnvelope, ApiOkEnvelope, ApiUnauthorized, ApiValidationError } from '../../core/docs/openapi.helpers.js';

const reward = {
  id: 1, brand: 'Metro de Quito', title: '1 Viaje en el Metro de Quito',
  subtitle: 'Pase QR válido en las 15 estaciones (Quitumbe a El Labrador).', category: 'transporte',
  points_cost: 80, original_price: 0.45, promo_price: null, redemption_type: 'QR_TICKET',
  image_url: null, logo_url: null, terms: 'Válido en las 15 estaciones del Metro de Quito.',
  user_active_count: 2, can_afford: true,
};
const path = '/api/v1/rewards';

export const RewardsDocs = {
  list: () => applyDecorators(
    ApiBearerAuth('bearer'),
    ApiOperation({
      summary: 'Catálogo de recompensas',
      description:
        'Recompensas **activas**, de la más barata a la más cara. `category` filtra (`all` por defecto). Cada una trae dos campos calculados para el usuario: ' +
        '`user_active_count` (cuántos cupones/QR **ACTIVOS** tiene de esa recompensa, para el contador de la tarjeta) y `can_afford` (si su saldo actual en **PUNTOS** alcanza). ' +
        '`original_price` y `promo_price` son USD (`promo_price` solo en promociones con precio rebajado).',
    }),
    ApiQuery({ name: 'category', required: false, enum: ['all', 'transporte', 'comida', 'cine'] }),
    ApiOkEnvelope(200, 'Catálogo.', [reward]),
    ApiValidationError(path, ['category: Invalid option: expected one of "all"|"transporte"|"comida"|"cine"']),
    ApiUnauthorized(path),
  ),

  get: () => applyDecorators(
    ApiBearerAuth('bearer'),
    ApiOperation({
      summary: 'Detalle de una recompensa',
      description:
        'Promoción completa con sus **locales válidos en Quito** (`locations`) y la lista de cupones/QR **activos del usuario** para esa recompensa ' +
        '(`active_redemptions`, más recientes primero), listos para navegar entre varios cupones en el modal.',
    }),
    ApiParam({ name: 'id', type: Number, example: 1 }),
    ApiOkEnvelope(200, 'Recompensa con locales y cupones activos.', {
      ...reward, locations: ['Quitumbe', 'El Recreo', 'La Carolina', 'El Labrador'],
      active_redemptions: [{
        id: 215, unique_uuid: '9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d',
        qr_payload: 'RQ-METRO|215|9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d|8f94a1c2e7b0', coupon_code: null,
        status: 'ACTIVE', points_spent: 80, expires_at: null, created_at: '2026-12-15T14:51:02.488Z',
      }],
    }),
    ApiErrorEnvelope(404, 'La recompensa no existe o está inactiva.', 'Reward not found', `${path}/999`),
    ApiUnauthorized(`${path}/1`),
  ),
};
