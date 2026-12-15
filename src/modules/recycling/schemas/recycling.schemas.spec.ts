import { createDeliverySchema, listDeliveriesQuerySchema, listStationsQuerySchema } from './recycling.schemas.js';

const token = 'RQ-DEP|ST-001|abcdef0123456789|aaaaaaaaaaaa';

describe('recycling schemas', () => {
  it('stations query: coerces numbers, needs lat+lng together, validates zone', () => {
    expect(listStationsQuerySchema.parse({ lat: '-0.2', lng: '-78.5', zone: 'SUR' })).toEqual({ lat: -0.2, lng: -78.5, zone: 'SUR' });
    expect(listStationsQuerySchema.safeParse({}).success).toBe(true);
    expect(listStationsQuerySchema.safeParse({ lat: '-0.2' }).success).toBe(false);
    expect(listStationsQuerySchema.safeParse({ zone: 'OESTE' }).success).toBe(false);
    expect(listStationsQuerySchema.safeParse({ lat: '999', lng: '0' }).success).toBe(false);
  });

  it('stations query: status and radius_km', () => {
    expect(listStationsQuerySchema.parse({ lat: '-0.2', lng: '-78.5', radius_km: '5', status: 'ONLINE' })).toEqual({
      lat: -0.2, lng: -78.5, radius_km: 5, status: 'ONLINE',
    });
    expect(listStationsQuerySchema.safeParse({ radius_km: '5' }).success).toBe(false);
    expect(listStationsQuerySchema.safeParse({ lat: '0', lng: '0', radius_km: '0' }).success).toBe(false);
    expect(listStationsQuerySchema.safeParse({ status: 'BROKEN' }).success).toBe(false);
  });

  it('delivery: valid body, bounds and duplicate materials', () => {
    const ok = { station_id: 1, qr_session_token: token, items: [{ material: 'PET', weight_kg: 1.2 }] };
    expect(createDeliverySchema.safeParse(ok).success).toBe(true);
    expect(createDeliverySchema.safeParse({ ...ok, items: [] }).success).toBe(false);
    expect(createDeliverySchema.safeParse({ ...ok, items: [{ material: 'GLASS', weight_kg: 1 }] }).success).toBe(false);
    expect(createDeliverySchema.safeParse({ ...ok, items: [{ material: 'PET', weight_kg: 0 }] }).success).toBe(false);
    expect(createDeliverySchema.safeParse({ ...ok, items: [{ material: 'PET', weight_kg: -1 }] }).success).toBe(false);
    expect(
      createDeliverySchema.safeParse({ ...ok, items: [{ material: 'PET', weight_kg: 1 }, { material: 'PET', weight_kg: 2 }] }).success,
    ).toBe(false);
    expect(createDeliverySchema.safeParse({ ...ok, station_id: '1' }).success).toBe(false);
  });

  it('history query: defaults and caps', () => {
    expect(listDeliveriesQuerySchema.parse({})).toEqual({ page: 1, per_page: 10 });
    expect(listDeliveriesQuerySchema.parse({ page: '2', per_page: '50', material: 'PET' })).toEqual({ page: 2, per_page: 50, material: 'PET' });
    expect(listDeliveriesQuerySchema.safeParse({ per_page: '51' }).success).toBe(false);
    expect(listDeliveriesQuerySchema.safeParse({ page: '0' }).success).toBe(false);
    expect(listDeliveriesQuerySchema.safeParse({ material: 'GLASS' }).success).toBe(false);
  });
});
