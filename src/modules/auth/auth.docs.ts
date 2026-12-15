import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiNoContentResponse, ApiOperation } from '@nestjs/swagger';
import {
  ApiErrorEnvelope, ApiOkEnvelope, ApiTooManyRequests, ApiUnauthorized, ApiValidationError, ApiZodBody,
} from '../../core/docs/openapi.helpers.js';
import { loginSchema, logoutSchema, refreshSchema, registerSchema } from './schemas/auth.schemas.js';

const user = { id: 1, name: 'Iván', email: 'ivan@reciquito.ec', sector: 'Sector Yavirac · Quito', points_balance: 0, is_admin: false };
const session = {
  access_token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxIiwiaXNzIjoicmVjaXF1aXRvLWFwaSJ9.s1gn4tur3',
  token_type: 'Bearer',
  refresh_token: 'rt_7Qm2c0n7r3t0Xk9b1fZ4aW8d5LhY6uPe',
  expires_in: 900,
};
const sessionSchema = {
  type: 'object',
  properties: {
    access_token: { type: 'string', description: 'JWT HS256 de 15 minutos. Enviar como `Authorization: Bearer <token>`.' },
    token_type: { type: 'string', example: 'Bearer' },
    refresh_token: { type: 'string', description: 'Token opaco de un solo uso (30 días, máximo 90 por sesión).' },
    expires_in: { type: 'integer', example: 900, description: 'Segundos de vida del access token.' },
    user: {
      type: 'object',
      properties: {
        id: { type: 'integer' }, name: { type: 'string' }, email: { type: 'string', format: 'email' },
        sector: { type: 'string', nullable: true }, points_balance: { type: 'integer' },
      },
    },
  },
};

export const AuthDocs = {
  register: () => applyDecorators(
    ApiOperation({
      summary: 'Crear cuenta',
      description:
        'Registra un ciudadano y **abre sesión de inmediato**: devuelve el par de tokens, sin necesidad de llamar a `login`. ' +
        'El correo se normaliza a minúsculas y debe ser único. La contraseña exige mínimo 8 caracteres y su confirmación. ' +
        'Límite: 10 peticiones por minuto por IP.',
    }),
    ApiZodBody(registerSchema, {
      name: 'Iván', email: 'ivan@reciquito.ec', password: 'Password123!', password_confirmation: 'Password123!',
      sector: 'Sector Yavirac · Quito',
    }),
    ApiOkEnvelope(201, 'Cuenta creada y sesión abierta.', { ...session, user }, sessionSchema),
    ApiErrorEnvelope(409, 'Ya existe una cuenta con ese correo.', 'Email already registered', '/api/v1/auth/register'),
    ApiValidationError('/api/v1/auth/register', ['password_confirmation: password_confirmation does not match password']),
    ApiTooManyRequests('/api/v1/auth/register', '10/min'),
  ),

  login: () => applyDecorators(
    ApiOperation({
      summary: 'Iniciar sesión',
      description:
        'Valida correo y contraseña y devuelve el par de tokens. Guardar ambos en `expo-secure-store`. ' +
        'Un correo inexistente y una contraseña incorrecta responden **igual** (401) para no revelar qué cuentas existen. ' +
        'Límite anti fuerza bruta: 10 intentos por minuto por IP.',
    }),
    ApiZodBody(loginSchema, { email: 'ivan@reciquito.ec', password: 'Password123!' }),
    ApiOkEnvelope(200, 'Credenciales válidas.', { ...session, user: { ...user, points_balance: 240 } }, sessionSchema),
    ApiErrorEnvelope(401, 'Correo o contraseña incorrectos.', 'Invalid email or password', '/api/v1/auth/login'),
    ApiValidationError('/api/v1/auth/login', ['email: Invalid email address']),
    ApiTooManyRequests('/api/v1/auth/login', '10/min'),
  ),

  refresh: () => applyDecorators(
    ApiOperation({
      summary: 'Renovar el access token',
      description:
        'Cambia un `refresh_token` por un par nuevo. **Rotación de un solo uso:** el refresh token enviado queda gastado. ' +
        'Si alguien reenvía uno ya gastado (señal de robo) se revoca toda la sesión y ambos tokens dejan de servir. ' +
        'Llamar cuando la API responda 401 por expiración. Límite: 20 por minuto.',
    }),
    ApiZodBody(refreshSchema, { refresh_token: session.refresh_token }),
    ApiOkEnvelope(200, 'Par nuevo de tokens.', session, { ...sessionSchema, properties: { ...sessionSchema.properties, user: undefined } }),
    ApiErrorEnvelope(401, 'Refresh token inválido, expirado, ya usado o revocado.', 'Invalid refresh token', '/api/v1/auth/refresh'),
    ApiValidationError('/api/v1/auth/refresh', ['refresh_token: Invalid input: expected string, received undefined']),
    ApiTooManyRequests('/api/v1/auth/refresh', '20/min'),
  ),

  logout: () => applyDecorators(
    ApiBearerAuth('bearer'),
    ApiOperation({
      summary: 'Cerrar sesión',
      description:
        'Revoca la sesión. Con `refresh_token` en el cuerpo cierra **solo ese dispositivo**; sin cuerpo cierra **todas** las sesiones del usuario. ' +
        'El access token ya emitido sigue siendo válido hasta que expire (máx. 15 min), por eso la app debe borrarlo del dispositivo.',
    }),
    ApiZodBody(logoutSchema, { refresh_token: session.refresh_token }, 'Opcional.'),
    ApiNoContentResponse({ description: 'Sesión cerrada. Sin cuerpo.' }),
    ApiUnauthorized('/api/v1/auth/logout'),
  ),
};
