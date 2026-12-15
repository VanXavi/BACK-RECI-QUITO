import { z } from 'zod';

export const paginationQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  per_page: z.coerce.number().int().min(1).max(100).default(20),
});

export const listUsersQuerySchema = paginationQuery.extend({ q: z.string().trim().min(1).max(100).optional() });
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;

export const listRedemptionsQuerySchema = paginationQuery.extend({ status: z.enum(['ACTIVE', 'USED', 'EXPIRED']).optional() });
export type ListRedemptionsQuery = z.infer<typeof listRedemptionsQuerySchema>;

export const listAuditQuerySchema = paginationQuery;
export type ListAuditQuery = z.infer<typeof listAuditQuerySchema>;

const zone = z.enum(['NORTE', 'CENTRO', 'SUR', 'VALLES']);
const material = z.enum(['PET', 'ALUMINUM', 'CARDBOARD']);

const stationFields = {
  name: z.string().trim().min(2).max(160),
  zone,
  address: z.string().trim().min(2).max(500),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  status: z.enum(['ONLINE', 'MAINTENANCE', 'FULL']),
  fill_percentage: z.number().int().min(0).max(100),
  accepted_materials: z.array(material).min(1).max(3).refine((a) => new Set(a).size === a.length, { message: 'Duplicate materials' }),
  schedule: z.string().trim().max(120).nullable(),
};

/** El código de la estación va dentro de los QR de sesión: se fija al crear y ya no cambia. */
export const createStationSchema = z.object({
  code: z.string().trim().regex(/^[A-Za-z0-9_-]{2,50}$/, 'code must be 2-50 letters, digits, "-" or "_"'),
  name: stationFields.name,
  zone: stationFields.zone,
  address: stationFields.address,
  latitude: stationFields.latitude,
  longitude: stationFields.longitude,
  status: stationFields.status.optional(),
  fill_percentage: stationFields.fill_percentage.optional(),
  accepted_materials: stationFields.accepted_materials,
  schedule: stationFields.schedule.optional(),
});
export type CreateStationInput = z.infer<typeof createStationSchema>;

export const updateStationSchema = z.object(stationFields).partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'At least one field is required' });
export type UpdateStationInput = z.infer<typeof updateStationSchema>;

const price = z.number().min(0).max(100_000);
const url = z.string().trim().url().max(2000);
const rewardFields = {
  brand: z.string().trim().min(1).max(120),
  title: z.string().trim().min(1).max(180),
  subtitle: z.string().trim().max(1000).nullable(),
  category: z.enum(['transporte', 'comida', 'cine']),
  points_cost: z.number().int().min(1).max(1_000_000),
  original_price: price.nullable(),
  promo_price: price.nullable(),
  redemption_type: z.enum(['QR_TICKET', 'COUPON_CODE']),
  image_url: url.nullable(),
  logo_url: url.nullable(),
  terms: z.string().trim().max(4000).nullable(),
  locations: z.array(z.string().trim().min(1).max(160)).max(100),
  is_active: z.boolean(),
};

export const createRewardSchema = z.object({
  brand: rewardFields.brand,
  title: rewardFields.title,
  subtitle: rewardFields.subtitle.optional(),
  category: rewardFields.category,
  points_cost: rewardFields.points_cost,
  original_price: rewardFields.original_price.optional(),
  promo_price: rewardFields.promo_price.optional(),
  redemption_type: rewardFields.redemption_type,
  image_url: rewardFields.image_url.optional(),
  logo_url: rewardFields.logo_url.optional(),
  terms: rewardFields.terms.optional(),
  locations: rewardFields.locations.optional(),
  is_active: rewardFields.is_active.optional(),
});
export type CreateRewardInput = z.infer<typeof createRewardSchema>;

export const updateRewardSchema = z.object(rewardFields).partial()
  .refine((v) => Object.keys(v).length > 0, { message: 'At least one field is required' });
export type UpdateRewardInput = z.infer<typeof updateRewardSchema>;
