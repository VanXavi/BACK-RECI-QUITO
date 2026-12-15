import { z } from 'zod';

export const listRewardsQuerySchema = z.object({
  category: z.enum(['all', 'transporte', 'comida', 'cine']).default('all'),
});
export type ListRewardsQuery = z.infer<typeof listRewardsQuerySchema>;

export const rewardIdParamSchema = z.coerce.number().int().positive();
