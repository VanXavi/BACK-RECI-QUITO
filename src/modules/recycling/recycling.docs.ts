import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiQuery } from '@nestjs/swagger';
import {
  ApiErrorEnvelope, ApiOkEnvelope, ApiUnauthorized, ApiValidationError, ApiZodBody,
} from '../../core/docs/openapi.helpers.js';
import { createDeliverySchema } from './schemas/recycling.schemas.js';

const station = {
  id: 1, code: 'ST-001', name: 'Estación El Labrador', zone: 'NORTE',
  address: 'Intermodal Metro / Parque Bicentenario Sur', latitude: -0.15892, longitude: -78.48561,
  status: 'ONLINE', fill_percentage: 25, accepted_materials: ['PET', 'ALUMINUM', 'CARDBOARD'],
  schedule: '06:00-22:00', distance_km: 3.42,
};
const token = 'RQ-DEP|ST-001|9f8e7d6c5b4a3921|3c1b7a90e4d2';
const delivery = {
  id: 87, station_id: 1, station_code: 'ST-001', station_name: 'Estación El Labrador',
  total_weight_kg: 1.5, containers_diverted: 75, points_earned: 27, rain_bonus_applied: false,
  created_at: '2026-12-15T14:51:02.488Z',
  items: [
    { material: 'PET', units: 40, weight_kg: 1 },
    { material: 'ALUMINUM', units: 35, weight_kg: 0.5 },
  ],
};
const MATERIALS_NOTE =
  'Materiales y conversión a envases: **PET** 25 g por botella (`peso / 0.025`), **ALUMINUM** 14 g por lata (`peso / 0.014`) y **CARDBOARD** 100 g por unidad de cartón compacto.';
const path = '/api/v1/recycling';

export const RecyclingDocs = {
  listStations: () => applyDecorators(
    ApiBearerAuth('bearer'),
    ApiOperation({
      summary: 'Listar puntos verdes',
      description:
        'Devuelve los **18 Puntos Verdes de Quito** (Norte, Centro, Sur y Valles) para pintar el mapa de la app. ' +
        'Con `lat` y `lng` (siempre juntas) cada estación incluye `distance_km` (Haversine) y la lista llega **ordenada de la más cercana a la más lejana**; ' +
        'sin coordenadas `distance_km` es `null` y el orden es por id. `zone` y `status` filtran por zona y estado; `radius_km` (requiere `lat`/`lng`) deja solo las estaciones a esa distancia o menos. `status` indica si la estación puede recibir entregas (`ONLINE`).',
    }),
    ApiQuery({ name: 'zone', required: false, enum: ['NORTE', 'CENTRO', 'SUR', 'VALLES'], description: 'Filtra por zona.' }),
    ApiQuery({ name: 'status', required: false, enum: ['ONLINE', 'MAINTENANCE', 'FULL'], description: 'Filtra por estado operativo.' }),
    ApiQuery({ name: 'radius_km', required: false, type: Number, example: 5, description: 'Radio máximo en km (1–100; requiere `lat` y `lng`).' }),
    ApiQuery({ name: 'lat', required: false, type: Number, example: -0.1807, description: 'Latitud del usuario (requiere `lng`).' }),
    ApiQuery({ name: 'lng', required: false, type: Number, example: -78.4678, description: 'Longitud del usuario (requiere `lat`).' }),
    ApiOkEnvelope(200, 'Estaciones (con distancia si se enviaron coordenadas).', [station, { ...station, id: 2, code: 'ST-002', name: 'Parque Bicentenario', distance_km: 4.1 }]),
    ApiValidationError(`${path}/stations`, ['lat: lat and lng must be sent together', 'radius_km: radius_km requires lat and lng']),
    ApiUnauthorized(`${path}/stations`),
  ),

  getStation: () => applyDecorators(
    ApiBearerAuth('bearer'),
    ApiOperation({
      summary: 'Ver un punto verde',
      description: 'Ficha completa de la estación al tocar su pin en el mapa: dirección, horario, materiales aceptados, estado y nivel de llenado.',
    }),
    ApiParam({ name: 'id', type: Number, example: 1 }),
    ApiOkEnvelope(200, 'Estación.', { ...station, distance_km: null }),
    ApiErrorEnvelope(404, 'No existe una estación con ese id.', 'Station not found', `${path}/stations/999`),
    ApiValidationError(`${path}/stations/abc`, ['Invalid input: expected number, received NaN']),
    ApiUnauthorized(`${path}/stations/1`),
  ),

  createDelivery: () => applyDecorators(
    ApiBearerAuth('bearer'),
    ApiOperation({
      summary: 'Registrar una entrega de reciclaje',
      description:
        'Se llama tras escanear el QR de la máquina recicladora. Valida el `qr_session_token` (`RQ-DEP|{código_estación}|{nonce}|{hmac}`: firma correcta, de la estación indicada y **no usado antes**), ' +
        'convierte el peso de cada material en envases desviados y calcula los **PUNTOS** (PET 12, ALUMINUM 30 y CARDBOARD 4 por kg). ' +
        `${MATERIALS_NOTE}\n\n` +
        'Si hay **bono por lluvia** (×1.10) los PUNTOS extra se acreditan aparte (`EARN_RAIN_BONUS`) y `rain_bonus_applied` es `true`. ' +
        'Todo ocurre en una **sola transacción** con bloqueo del usuario: se crean la entrega y sus ítems, los movimientos en `point_transactions` y se actualizan `points_balance`, `total_kg_recovered` y `total_containers_diverted`. ' +
        'La estación debe estar `ONLINE` y aceptar cada material enviado; cada material aparece una sola vez (1 a 3 ítems).',
    }),
    ApiZodBody(createDeliverySchema, {
      station_id: 1, qr_session_token: token,
      items: [{ material: 'PET', weight_kg: 1 }, { material: 'ALUMINUM', weight_kg: 0.5 }],
    }),
    ApiOkEnvelope(201, 'Entrega registrada y PUNTOS acreditados.', {
      delivery_id: 87, station: { id: 1, code: 'ST-001', name: 'Estación El Labrador' },
      total_weight_kg: 1.5, containers_diverted: 75, base_points: 27, rain_bonus_applied: false,
      rain_bonus_points: 0, points_earned: 27, new_points_balance: 267,
      items: [{ material: 'PET', units: 40, weight_kg: 1 }, { material: 'ALUMINUM', units: 35, weight_kg: 0.5 }],
      created_at: '2026-12-15T14:51:02.488Z',
    }),
    ApiErrorEnvelope(404, 'La estación no existe.', 'Station not found', `${path}/deliveries`),
    ApiErrorEnvelope(409, 'El `qr_session_token` ya se usó, o la estación está en `MAINTENANCE`/`FULL`.', 'qr_session_token already used', `${path}/deliveries`),
    ApiErrorEnvelope(422, 'Token inválido, de otra estación, material no aceptado o cuerpo mal formado.', 'Invalid qr_session_token', `${path}/deliveries`),
    ApiUnauthorized(`${path}/deliveries`),
  ),

  listDeliveries: () => applyDecorators(
    ApiBearerAuth('bearer'),
    ApiOperation({
      summary: 'Historial de entregas',
      description:
        'Entregas del usuario autenticado, **más recientes primero**, paginadas (vista «Ver puntos >»). `material` deja solo las entregas que incluyen ese material. ' +
        '`per_page` admite hasta 50. La respuesta trae `items` y `pagination` (`page`, `per_page`, `total`, `total_pages`).',
    }),
    ApiQuery({ name: 'page', required: false, type: Number, example: 1 }),
    ApiQuery({ name: 'per_page', required: false, type: Number, example: 10, description: 'Máximo 50.' }),
    ApiQuery({ name: 'material', required: false, enum: ['PET', 'ALUMINUM', 'CARDBOARD'] }),
    ApiOkEnvelope(200, 'Página de entregas.', { items: [delivery], pagination: { page: 1, per_page: 10, total: 1, total_pages: 1 } }),
    ApiValidationError(`${path}/deliveries`, ['per_page: Too big: expected number to be <=50']),
    ApiUnauthorized(`${path}/deliveries`),
  ),
};
