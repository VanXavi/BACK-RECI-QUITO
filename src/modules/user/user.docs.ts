import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import {
  ApiErrorEnvelope, ApiOkEnvelope, ApiUnauthorized, ApiValidationError, ApiZodBody,
} from '../../core/docs/openapi.helpers.js';
import { updateProfileSchema } from './schemas/user.schemas.js';

const profile = {
  id: 1, name: 'Iván', email: 'ivan@reciquito.ec', sector: 'Sector Yavirac · Quito', avatar_url: null, is_admin: false,
  points_balance: 240, total_kg_recovered: 52.5, total_containers_diverted: 1840,
  level: { name: 'Árbol', min: 50, next_at: 150 },
  active_coupons_count: 1,
  active_coupons: [{
    id: 215, reward_id: 1, brand: 'Metro de Quito', title: '1 Viaje en el Metro de Quito', redemption_type: 'QR_TICKET',
    coupon_code: null, qr_payload: 'RQ-METRO|215|9b1deb4d-3b7d-4bad-9bdd-2b0d7b3dcb6d|8f94a1c2e7b0',
    expires_at: null, created_at: '2026-12-15T14:51:02.488Z',
  }],
  created_at: '2026-12-01T10:00:00.000Z',
};

export const UserDocs = {
  getProfile: () => applyDecorators(
    ApiBearerAuth('bearer'),
    ApiOperation({
      summary: 'Ver mi perfil',
      description:
        'Perfil del usuario autenticado con su saldo en **PUNTOS**, kilos y envases acumulados, su **nivel ciudadano** ' +
        '(Semilla 0 kg · Brote 10 · Árbol 50 · Bosque 150; `next_at` es `null` en el último) y los cupones/QR **ACTIVOS** ' +
        '(más recientes primero). `active_coupons_count` es su cantidad. Nunca incluye la contraseña.',
    }),
    ApiOkEnvelope(200, 'Perfil del usuario.', profile),
    ApiUnauthorized('/api/v1/user/profile'),
  ),

  updateProfile: () => applyDecorators(
    ApiBearerAuth('bearer'),
    ApiOperation({
      summary: 'Actualizar mi perfil',
      description:
        'Actualiza nombre, sector y/o contraseña; enviar solo lo que cambia (al menos un campo). `sector` acepta `null` para borrarlo. ' +
        'Para cambiar la contraseña son obligatorios `current_password`, `new_password` y `new_password_confirmation`. ' +
        'Un cambio de contraseña **cierra todas las sesiones** en todos los dispositivos: hay que iniciar sesión de nuevo.',
    }),
    ApiZodBody(updateProfileSchema, { name: 'Iván Andrade', sector: 'Sector La Loma · Quito' }),
    ApiOkEnvelope(200, 'Perfil actualizado (misma forma que `GET /user/profile`).', { ...profile, name: 'Iván Andrade', sector: 'Sector La Loma · Quito' }),
    ApiErrorEnvelope(403, 'La contraseña actual es incorrecta.', 'Current password is incorrect', '/api/v1/user/profile'),
    ApiValidationError('/api/v1/user/profile', ['current_password: current_password is required to set new_password']),
    ApiUnauthorized('/api/v1/user/profile'),
  ),
};
