import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery, ApiNoContentResponse } from '@nestjs/swagger';
import {
  ApiErrorEnvelope, ApiOkEnvelope, ApiTooManyRequests, ApiUnauthorized, ApiValidationError, ApiZodBody,
} from '../../core/docs/openapi.helpers.js';
import {
  createRewardSchema, createStationSchema, updateRewardSchema, updateStationSchema,
} from './schemas/admin.schemas.js';
import {
  createSectorRuleSchema, previewSectorSchema, updatePointsSettingsSchema, updateSectorRuleSchema,
} from '../settings/schemas/settings.schemas.js';

const base = '/api/v1/admin';
const PANEL = 'Ruta del panel de administración: exige una cuenta con `is_admin` (ver `ADMIN_EMAILS`).';
const AUDITED = 'El cambio queda en la auditoría (quién, qué, antes y después).';

/** Guard común: bearer + 401 + 403 + límite de tasa. */
const guarded = (path: string) => [
  ApiBearerAuth('bearer'),
  ApiUnauthorized(path),
  ApiErrorEnvelope(403, 'La cuenta es válida pero no es administradora.', 'Administrator access required', path),
  ApiTooManyRequests(path, '300/min'),
];

const pagination = { page: 1, per_page: 20, total: 1, total_pages: 1 };
const pageQueries = [
  ApiQuery({ name: 'page', required: false, type: Number, example: 1 }),
  ApiQuery({ name: 'per_page', required: false, type: Number, example: 20, description: 'Máximo 100.' }),
];
const idParam = ApiParam({ name: 'id', type: Number, example: 7 });

const rates = [
  { material: 'PET', points_per_kg: 12, unit_weight_kg: 0.025 },
  { material: 'ALUMINUM', points_per_kg: 30, unit_weight_kg: 0.014 },
  { material: 'CARDBOARD', points_per_kg: 4, unit_weight_kg: 0.1 },
];
const pointsSettings = { rates, rain_bonus_multiplier: 1.1, redemption_ttl_days: 30 };
const rule = { id: 3, zone: 'VALLES', keyword: 'cumbay', position: 20, enabled: true };
const station = {
  id: 1, code: 'ST-001', name: 'Estación El Labrador', zone: 'NORTE', address: 'Intermodal Metro / Parque Bicentenario Sur',
  latitude: -0.15892, longitude: -78.48561, status: 'ONLINE', fill_percentage: 25,
  accepted_materials: ['PET', 'ALUMINUM', 'CARDBOARD'], schedule: '06:00-22:00', created_at: '2026-12-01T10:00:00.000Z',
};
const reward = {
  id: 2, brand: 'Kobe Sushi & Rolls', title: 'Descuento en Combo 50 Bocados Sushi', subtitle: '50% OFF', category: 'comida', points_cost: 150,
  original_price: 24, promo_price: 12, redemption_type: 'COUPON_CODE', image_url: null, logo_url: null, terms: 'No acumulable.',
  locations: ['KOBE Quito'], is_active: true, created_at: '2026-12-01T10:00:00.000Z',
};
const userRow = {
  id: 12, name: 'Iván', email: 'ivan@reciquito.ec', sector: 'Sector Yavirac · Quito', points_balance: 240,
  total_kg_recovered: 52.5, total_containers_diverted: 1840, is_admin: false, created_at: '2026-11-20T09:00:00.000Z',
};

export const AdminDocs = {
  me: () => applyDecorators(
    ApiBearerAuth('bearer'),
    ApiOperation({
      summary: 'Comprobar acceso de administrador',
      description:
        'Devuelve la identidad del administrador autenticado. El panel lo llama tras el login para confirmar que la cuenta tiene el rol. ' +
        'Los administradores se definen en `ADMIN_EMAILS` (todos con `ADMIN_PASSWORD`) y se sincronizan al arrancar el servidor. ' +
        'El rol se lee de la base en cada petición: si se quita el correo de la lista, el acceso se pierde en el siguiente arranque aunque el token siga vigente.',
    }),
    ApiOkEnvelope(200, 'La cuenta es administradora.', { id: 7, name: 'admin', email: 'admin@app.com', is_admin: true }),
    ApiUnauthorized('/api/v1/admin/me'),
    ApiErrorEnvelope(403, 'La cuenta es válida pero no es administradora.', 'Administrator access required', '/api/v1/admin/me'),
  ),

  getPoints: () => applyDecorators(
    ApiOperation({
      summary: 'Ver parámetros de PUNTOS',
      description:
        `${PANEL} Devuelve la tarifa vigente de cada material (PUNTOS por kg y peso de un envase), el multiplicador del bono por lluvia y los días de caducidad de cupones y QR. ` +
        'Son los valores que usan las entregas y los canjes nuevos.',
    }),
    ApiOkEnvelope(200, 'Parámetros vigentes.', pointsSettings),
    ...guarded(`${base}/settings/points`),
  ),
  putPoints: () => applyDecorators(
    ApiOperation({
      summary: 'Actualizar parámetros de PUNTOS',
      description:
        `${PANEL} Reemplaza **todas** las tarifas y ajustes a la vez (\`rates\` lleva los tres materiales exactamente una vez). Límites: \`points_per_kg\` 0–1000, \`unit_weight_kg\` 0.001–5, \`rain_bonus_multiplier\` 1.00–3.00 y \`redemption_ttl_days\` 1–365. ` +
        `Solo afecta a las entregas y canjes **posteriores**: el historial de PUNTOS no se recalcula. ${AUDITED}`,
    }),
    ApiZodBody(updatePointsSettingsSchema, pointsSettings),
    ApiOkEnvelope(200, 'Parámetros guardados.', pointsSettings),
    ApiValidationError(`${base}/settings/points`, ['rain_bonus_multiplier: Too big: expected number to be <=3']),
    ...guarded(`${base}/settings/points`),
  ),

  listRules: () => applyDecorators(
    ApiOperation({
      summary: 'Listar reglas de zona',
      description:
        `${PANEL} Reglas que asignan el sector de un usuario a una zona (NORTE, CENTRO, SUR, VALLES). Gana la primera regla habilitada por \`position\` cuya palabra clave aparezca al inicio de una palabra del sector; sin coincidencia la zona es CENTRO.`,
    }),
    ApiOkEnvelope(200, 'Reglas ordenadas por prioridad.', [rule]),
    ...guarded(`${base}/sector-rules`),
  ),
  createRule: () => applyDecorators(
    ApiOperation({
      summary: 'Crear regla de zona',
      description:
        `${PANEL} Añade una palabra clave a una zona. Se guarda en minúsculas y sin acentos. Sin \`position\` se coloca al final (menor prioridad). ${AUDITED}`,
    }),
    ApiZodBody(createSectorRuleSchema, { zone: 'VALLES', keyword: 'Pifo' }),
    ApiOkEnvelope(201, 'Regla creada.', { ...rule, keyword: 'pifo' }),
    ApiValidationError(`${base}/sector-rules`, ['keyword: Too small: expected string to have >=2 characters']),
    ...guarded(`${base}/sector-rules`),
  ),
  updateRule: () => applyDecorators(
    ApiOperation({
      summary: 'Editar regla de zona',
      description: `${PANEL} Cambia zona, palabra clave, prioridad o la habilita/deshabilita. Debe enviarse al menos un campo. ${AUDITED}`,
    }),
    idParam,
    ApiZodBody(updateSectorRuleSchema, { enabled: false }),
    ApiOkEnvelope(200, 'Regla actualizada.', { ...rule, enabled: false }),
    ApiErrorEnvelope(404, 'La regla no existe.', 'Sector rule not found', `${base}/sector-rules/99`),
    ApiValidationError(`${base}/sector-rules/3`, ['At least one field is required']),
    ...guarded(`${base}/sector-rules/3`),
  ),
  deleteRule: () => applyDecorators(
    ApiOperation({ summary: 'Borrar regla de zona', description: `${PANEL} Elimina la regla; los sectores que dependían de ella pasan a la siguiente coincidencia o a CENTRO. ${AUDITED}` }),
    idParam,
    ApiNoContentResponse({ description: 'Regla borrada.' }),
    ApiErrorEnvelope(404, 'La regla no existe.', 'Sector rule not found', `${base}/sector-rules/99`),
    ...guarded(`${base}/sector-rules/3`),
  ),
  previewRule: () => applyDecorators(
    ApiOperation({
      summary: 'Probar un sector',
      description: `${PANEL} Dice a qué zona caería un texto de sector con las reglas actuales y qué regla coincidió (\`rule: null\` si no hubo ninguna y se aplicó CENTRO). No modifica nada.`,
    }),
    ApiZodBody(previewSectorSchema, { sector: 'Cumbayá · Quito' }),
    ApiOkEnvelope(200, 'Zona resultante.', { sector: 'Cumbayá · Quito', zone: 'VALLES', rule: rule }),
    ApiValidationError(`${base}/sector-rules/preview`, ['sector: Invalid input: expected string, received undefined']),
    ...guarded(`${base}/sector-rules/preview`),
  ),

  listStations: () => applyDecorators(
    ApiOperation({ summary: 'Listar estaciones (admin)', description: `${PANEL} Todas las estaciones, también las que están en mantenimiento o llenas, ordenadas por código. Sin caché.` }),
    ApiOkEnvelope(200, 'Estaciones.', [station]),
    ...guarded(`${base}/stations`),
  ),
  createStation: () => applyDecorators(
    ApiOperation({
      summary: 'Crear estación',
      description: `${PANEL} Da de alta un Punto Verde. El \`code\` es único y no se puede cambiar después porque va dentro de los QR de sesión. ${AUDITED}`,
    }),
    ApiZodBody(createStationSchema, {
      code: 'ST-019', name: 'Parque Metropolitano', zone: 'NORTE', address: 'Av. Simón Bolívar', latitude: -0.1774, longitude: -78.4423,
      accepted_materials: ['PET', 'ALUMINUM'], schedule: '06:00-18:00',
    }),
    ApiOkEnvelope(201, 'Estación creada.', { ...station, id: 19, code: 'ST-019' }),
    ApiErrorEnvelope(409, 'Ya existe una estación con ese código.', 'Station code already exists', `${base}/stations`),
    ApiValidationError(`${base}/stations`, ['latitude: Too big: expected number to be <=90']),
    ...guarded(`${base}/stations`),
  ),
  updateStation: () => applyDecorators(
    ApiOperation({
      summary: 'Editar estación',
      description: `${PANEL} Cambia estado (\`ONLINE\`, \`MAINTENANCE\`, \`FULL\`), llenado, materiales aceptados, horario o datos de ubicación. No hay borrado: para retirar una estación se pone en \`MAINTENANCE\`. ${AUDITED}`,
    }),
    idParam,
    ApiZodBody(updateStationSchema, { status: 'MAINTENANCE', fill_percentage: 100 }),
    ApiOkEnvelope(200, 'Estación actualizada.', { ...station, status: 'MAINTENANCE', fill_percentage: 100 }),
    ApiErrorEnvelope(404, 'La estación no existe.', 'Station not found', `${base}/stations/99`),
    ApiValidationError(`${base}/stations/1`, ['fill_percentage: Too big: expected number to be <=100']),
    ...guarded(`${base}/stations/1`),
  ),

  listRewards: () => applyDecorators(
    ApiOperation({ summary: 'Listar recompensas (admin)', description: `${PANEL} Todo el catálogo, también las recompensas desactivadas. Sin caché.` }),
    ApiOkEnvelope(200, 'Recompensas.', [reward]),
    ...guarded(`${base}/rewards`),
  ),
  createReward: () => applyDecorators(
    ApiOperation({ summary: 'Crear recompensa', description: `${PANEL} Añade una recompensa al catálogo. El catálogo público se refresca de inmediato. ${AUDITED}` }),
    ApiZodBody(createRewardSchema, {
      brand: 'Metro de Quito', title: '1 Viaje en el Metro de Quito', category: 'transporte', points_cost: 80,
      original_price: 0.45, redemption_type: 'QR_TICKET', locations: ['Quitumbe', 'El Labrador'],
    }),
    ApiOkEnvelope(201, 'Recompensa creada.', reward),
    ApiValidationError(`${base}/rewards`, ['points_cost: Too small: expected number to be >=1']),
    ...guarded(`${base}/rewards`),
  ),
  updateReward: () => applyDecorators(
    ApiOperation({
      summary: 'Editar recompensa',
      description: `${PANEL} Cambia costo en PUNTOS, textos, precios o la activa/desactiva (\`is_active\`). Los canjes ya hechos no cambian. ${AUDITED}`,
    }),
    idParam,
    ApiZodBody(updateRewardSchema, { points_cost: 180, is_active: true }),
    ApiOkEnvelope(200, 'Recompensa actualizada.', { ...reward, points_cost: 180 }),
    ApiErrorEnvelope(404, 'La recompensa no existe.', 'Reward not found', `${base}/rewards/99`),
    ApiValidationError(`${base}/rewards/2`, ['At least one field is required']),
    ...guarded(`${base}/rewards/2`),
  ),

  metrics: () => applyDecorators(
    ApiOperation({
      summary: 'Métricas generales',
      description: `${PANEL} Totales de la operación: usuarios, entregas, kg recuperados, envases, PUNTOS emitidos y gastados, canjes por estado y estaciones en línea.`,
    }),
    ApiOkEnvelope(200, 'Métricas.', {
      users: 120, admins: 2, deliveries: 540, total_kg_recovered: 812.4, containers_diverted: 21300, deliveries_with_rain_bonus: 96,
      points_issued: 15200, points_spent: 9100, redemptions_by_status: { active: 12, used: 80, expired: 4 }, stations: { total: 18, online: 16 },
    }),
    ...guarded(`${base}/metrics`),
  ),
  listUsers: () => applyDecorators(
    ApiOperation({
      summary: 'Buscar usuarios',
      description: `${PANEL} Lista paginada, más recientes primero. \`q\` busca (sin distinguir mayúsculas) en nombre, correo y sector. Nunca incluye contraseñas ni tokens.`,
    }),
    ApiQuery({ name: 'q', required: false, type: String, example: 'ivan' }),
    ...pageQueries,
    ApiOkEnvelope(200, 'Página de usuarios.', { items: [userRow], pagination }),
    ApiValidationError(`${base}/users`, ['per_page: Too big: expected number to be <=100']),
    ...guarded(`${base}/users`),
  ),
  getUser: () => applyDecorators(
    ApiOperation({
      summary: 'Detalle de usuario',
      description: `${PANEL} Perfil del usuario con sus últimas 10 entregas, 10 canjes y 20 movimientos de PUNTOS. Solo lectura.`,
    }),
    idParam,
    ApiOkEnvelope(200, 'Usuario con su actividad reciente.', {
      ...userRow,
      recent_deliveries: [{ id: 87, station: 'Estación El Labrador', total_weight_kg: 1.5, containers_diverted: 75, points_earned: 27, rain_bonus_applied: false, created_at: '2026-12-15T14:51:02.488Z' }],
      recent_redemptions: [{ id: 5, title: '1 Viaje en el Metro de Quito', brand: 'Metro de Quito', status: 'ACTIVE', points_spent: 80, expires_at: '2027-01-14T14:00:00.000Z', used_at: null, created_at: '2026-12-15T14:00:00.000Z' }],
      recent_transactions: [{ id: 31, type: 'EARN_DELIVERY', amount: 27, balance_after: 267, created_at: '2026-12-15T14:51:02.488Z' }],
    }),
    ApiErrorEnvelope(404, 'El usuario no existe.', 'User not found', `${base}/users/99`),
    ...guarded(`${base}/users/12`),
  ),
  listRedemptions: () => applyDecorators(
    ApiOperation({ summary: 'Listar canjes', description: `${PANEL} Canjes de todos los usuarios, más recientes primero, con filtro opcional por estado.` }),
    ApiQuery({ name: 'status', required: false, enum: ['ACTIVE', 'USED', 'EXPIRED'] }),
    ...pageQueries,
    ApiOkEnvelope(200, 'Página de canjes.', {
      items: [{ id: 5, status: 'ACTIVE', points_spent: 80, coupon_code: null, expires_at: '2027-01-14T14:00:00.000Z', used_at: null, created_at: '2026-12-15T14:00:00.000Z', user_id: 12, user_name: 'Iván', reward_title: '1 Viaje en el Metro de Quito', reward_brand: 'Metro de Quito' }],
      pagination,
    }),
    ApiValidationError(`${base}/redemptions`, ['status: Invalid option: expected one of "ACTIVE"|"USED"|"EXPIRED"']),
    ...guarded(`${base}/redemptions`),
  ),
  auditLog: () => applyDecorators(
    ApiOperation({ summary: 'Auditoría de cambios', description: `${PANEL} Registro de los cambios hechos desde el panel (parámetros, zonas, estaciones y recompensas), con quién, cuándo y los valores antes y después. Más recientes primero.` }),
    ...pageQueries,
    ApiOkEnvelope(200, 'Página de auditoría.', {
      items: [{ id: 9, action: 'update', entity: 'points_settings', entity_id: null, before: pointsSettings, after: { ...pointsSettings, rain_bonus_multiplier: 1.25 }, created_at: '2026-12-15T15:00:00.000Z', admin_id: 7, admin_name: 'admin' }],
      pagination,
    }),
    ApiValidationError(`${base}/audit-log`, ['page: Too small: expected number to be >=1']),
    ...guarded(`${base}/audit-log`),
  ),
};
