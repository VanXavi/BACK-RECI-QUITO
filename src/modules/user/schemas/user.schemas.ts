import { z } from 'zod';

const password = z.string().min(8).max(128);

export const updateProfileSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    sector: z.string().trim().min(1).max(120).nullable().optional(),
    current_password: z.string().min(1).max(128).optional(),
    new_password: password.optional(),
    new_password_confirmation: z.string().optional(),
  })
  .refine((v) => !v.new_password || Boolean(v.current_password), {
    message: 'current_password is required to set new_password',
    path: ['current_password'],
  })
  .refine((v) => !v.new_password || v.new_password === v.new_password_confirmation, {
    message: 'new_password_confirmation does not match new_password',
    path: ['new_password_confirmation'],
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'At least one field is required' });
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
