import { applyDecorators } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation } from '@nestjs/swagger';
import { ApiOkEnvelope, ApiUnauthorized } from '../../core/docs/openapi.helpers.js';

const card = {
  id: 2, brand: 'Kobe Sushi & Rolls', title: 'Descuento en Combo 50 Bocados Sushi', category: 'comida',
  points_cost: 150, redemption_type: 'COUPON_CODE', image_url: null, logo_url: null,
};
const path = '/api/v1/dashboard';

export const DashboardDocs = {
  summary: () => applyDecorators(
    ApiBearerAuth('bearer'),
    ApiOperation({
      summary: 'Resumen de Inicio',
      description:
        'Todos los datos de la pantalla **Inicio** en una sola llamada:\n\n' +
        '- Saldo en **PUNTOS**, kilos recuperados, envases desviados de alcantarillas y `level` ciudadano.\n' +
        '- `next_goal`: la recompensa **más cercana que el saldo aún no alcanza**, con `points_needed` y `progress_pct` (0-100) para la barra de progreso. Es `null` si el saldo ya cubre todo el catálogo.\n' +
        '- `quick_rewards`: hasta 4 recompensas **al alcance del saldo**, de la más barata a la más cara.\n' +
        '- `recent_deliveries`: las últimas 5 entregas con estación, peso, envases, PUNTOS y si llevaron bono por lluvia.',
    }),
    ApiOkEnvelope(200, 'Resumen del usuario.', {
      user: { id: 1, name: 'Iván', sector: 'Sector Yavirac · Quito' },
      points_balance: 240, total_kg_recovered: 52.5, total_containers_diverted: 1840,
      level: { name: 'Árbol', min: 50, next_at: 150 },
      next_goal: { reward: { ...card, id: 4, brand: 'KFC Ecuador', title: 'Combo KFC (2 Presas + Papas + Sundae + Pepsi)', points_cost: 300 }, points_needed: 60, progress_pct: 80 },
      quick_rewards: [
        { ...card, id: 1, brand: 'Metro de Quito', title: '1 Viaje en el Metro de Quito', category: 'transporte', points_cost: 80, redemption_type: 'QR_TICKET', can_afford: true },
        { ...card, can_afford: true },
      ],
      recent_deliveries: [{
        id: 87, station_id: 1, station_name: 'Estación El Labrador', total_weight_kg: 1.5, containers_diverted: 75,
        points_earned: 27, rain_bonus_applied: false, created_at: '2026-12-15T14:51:02.488Z',
        items: [{ material: 'PET', units: 40, weight_kg: 1 }, { material: 'ALUMINUM', units: 35, weight_kg: 0.5 }],
      }],
    }),
    ApiUnauthorized(`${path}/summary`),
  ),

  pluvialStatus: () => applyDecorators(
    ApiBearerAuth('bearer'),
    ApiOperation({
      summary: 'Estado pluvial y bono por lluvia',
      description:
        'Clima actual del **sector del usuario** (`temperature_c`, `weather_condition`: `CLEAR`, `CLOUDY`, `LIGHT_RAIN`, `RAIN`, `STORM`) y si el **bono por lluvia** está activo. ' +
        'Con llovizna, lluvia o tormenta `rain_bonus_active` es `true` y `multiplier` vale `1.10` (+10% de PUNTOS en las entregas); si no, `1`. ' +
        '`message` es el aviso preventivo listo para mostrar. El sector de texto libre se asigna a una zona (NORTE, CENTRO, SUR, VALLES) por palabras clave y, sin pistas, a CENTRO.\n\n' +
        '**Fuente del clima:** hoy es un clima **simulado** determinista por zona y hora de Quito (más lluvia por la tarde), `source: "mock"`; la fuente es intercambiable sin cambiar este contrato. ' +
        'Las entregas usan exactamente esta misma regla al calcular el bono.',
    }),
    ApiOkEnvelope(200, 'Estado pluvial del sector.', {
      sector: 'Sector Yavirac · Quito', zone: 'CENTRO', temperature_c: 13.5, weather_condition: 'RAIN', weather_label: 'Lluvia',
      precipitation_mm: 4.5, rain_bonus_active: true, multiplier: 1.1,
      message: 'Lluvia en tu sector: ¡bono activo! Recicla ahora y gana +10% de PUNTOS mientras ayudas a evitar taponamientos en desagües y quebradas.',
      source: 'mock', updated_at: '2026-12-15T20:10:00.000Z',
    }),
    ApiUnauthorized(`${path}/pluvial-status`),
  ),
};
