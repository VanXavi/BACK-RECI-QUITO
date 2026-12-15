import { z } from 'zod';

const zone = z.enum(['NORTE', 'CENTRO', 'SUR', 'VALLES']);

const rate = z.object({
  material: z.enum(['PET', 'ALUMINUM', 'CARDBOARD']),
  points_per_kg: z.number().min(0).max(1000),
  unit_weight_kg: z.number().min(0.001).max(5),
});

/** Parámetros de PUNTOS. Los límites protegen la economía de la app de un error de tecleo. */
export const updatePointsSettingsSchema = z.object({
  // Lista (no objeto por material): el envelope pasa las claves a minúsculas y rompería `PET`.
  rates: z.array(rate).length(3).refine((r) => new Set(r.map((x) => x.material)).size === 3, {
    message: 'rates must contain PET, ALUMINUM and CARDBOARD exactly once',
  }),
  rain_bonus_multiplier: z.number().min(1).max(3),
  redemption_ttl_days: z.number().int().min(1).max(365),
});
export type UpdatePointsSettingsInput = z.infer<typeof updatePointsSettingsSchema>;

const keyword = z.string().trim().min(2).max(80);

export const createSectorRuleSchema = z.object({
  zone,
  keyword,
  position: z.number().int().min(0).max(100_000).optional(),
  enabled: z.boolean().optional(),
});
export type CreateSectorRuleInput = z.infer<typeof createSectorRuleSchema>;

export const updateSectorRuleSchema = z
  .object({
    zone: zone.optional(),
    keyword: keyword.optional(),
    position: z.number().int().min(0).max(100_000).optional(),
    enabled: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'At least one field is required' });
export type UpdateSectorRuleInput = z.infer<typeof updateSectorRuleSchema>;

export const previewSectorSchema = z.object({ sector: z.string().max(200) });
export type PreviewSectorInput = z.infer<typeof previewSectorSchema>;
