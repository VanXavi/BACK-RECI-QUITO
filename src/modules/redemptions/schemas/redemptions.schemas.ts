import { UnprocessableEntityException } from '@nestjs/common';
import { z } from 'zod';

export const redeemSchema = z.object({ reward_id: z.number().int().positive() });
export type RedeemInput = z.infer<typeof redeemSchema>;

export const listRedemptionsQuerySchema = z.object({
  status: z.enum(['ACTIVE', 'USED', 'EXPIRED']).optional(),
  reward_id: z.coerce.number().int().positive().optional(),
});
export type ListRedemptionsQuery = z.infer<typeof listRedemptionsQuerySchema>;

export const redemptionIdParamSchema = z.coerce.number().int().positive();

/** `Idempotency-Key`: texto corto y seguro (UUID, ULID, etc.). Opcional; sin ella el canje se comporta como siempre. */
export const idempotencyKeySchema = z
  .string()
  .regex(/^[A-Za-z0-9._-]{8,64}$/, 'Idempotency-Key must be 8-64 characters: letters, digits, dot, underscore or hyphen')
  .optional();

/** Valida la cabecera a mano (los `@Headers` no pasan por el pipe de esquemas): 422 como el resto de validaciones. */
export function parseIdempotencyKey(raw: string | undefined): string | undefined {
  const parsed = idempotencyKeySchema.safeParse(raw);
  if (!parsed.success) throw new UnprocessableEntityException(parsed.error.issues[0]!.message);
  return parsed.data;
}
