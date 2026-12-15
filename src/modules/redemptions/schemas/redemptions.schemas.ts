import { z } from 'zod';

export const redeemSchema = z.object({ reward_id: z.number().int().positive() });
export type RedeemInput = z.infer<typeof redeemSchema>;

export const listRedemptionsQuerySchema = z.object({
  status: z.enum(['ACTIVE', 'USED', 'EXPIRED']).optional(),
  reward_id: z.coerce.number().int().positive().optional(),
});
export type ListRedemptionsQuery = z.infer<typeof listRedemptionsQuerySchema>;

export const redemptionIdParamSchema = z.coerce.number().int().positive();
