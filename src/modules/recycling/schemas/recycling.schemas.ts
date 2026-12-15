import { z } from 'zod';
import { MATERIALS } from '../utils/delivery-rules.js';

export const zoneEnum = z.enum(['NORTE', 'CENTRO', 'SUR', 'VALLES']);
export const stationStatusEnum = z.enum(['ONLINE', 'MAINTENANCE', 'FULL']);
export const materialEnum = z.enum(MATERIALS as [string, ...string[]]) as z.ZodEnum<{
  PET: 'PET'; ALUMINUM: 'ALUMINUM'; CARDBOARD: 'CARDBOARD';
}>;

export const listStationsQuerySchema = z
  .object({
    zone: zoneEnum.optional(),
    status: stationStatusEnum.optional(),
    lat: z.coerce.number().min(-90).max(90).optional(),
    lng: z.coerce.number().min(-180).max(180).optional(),
    radius_km: z.coerce.number().positive().max(100).optional(),
  })
  .refine((q) => (q.lat === undefined) === (q.lng === undefined), {
    message: 'lat and lng must be sent together',
    path: ['lat'],
  })
  .refine((q) => q.radius_km === undefined || q.lat !== undefined, {
    message: 'radius_km requires lat and lng',
    path: ['radius_km'],
  });
export type ListStationsQuery = z.infer<typeof listStationsQuerySchema>;

export const stationIdParamSchema = z.coerce.number().int().positive();

export const createDeliverySchema = z.object({
  station_id: z.number().int().positive(),
  qr_session_token: z.string().trim().min(10).max(255),
  items: z
    .array(z.object({ material: materialEnum, weight_kg: z.number().positive().max(500) }))
    .min(1)
    .max(3)
    .refine((items) => new Set(items.map((i) => i.material)).size === items.length, {
      message: 'each material can appear only once',
    }),
});
export type CreateDeliveryInput = z.infer<typeof createDeliverySchema>;

export const listDeliveriesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  per_page: z.coerce.number().int().min(1).max(50).default(10),
  material: materialEnum.optional(),
});
export type ListDeliveriesQuery = z.infer<typeof listDeliveriesQuerySchema>;
