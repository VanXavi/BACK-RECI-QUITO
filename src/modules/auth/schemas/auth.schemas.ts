import { z } from 'zod';

const email = z.string().trim().toLowerCase().pipe(z.email().max(255));
const password = z.string().min(8).max(128);

export const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    email,
    password,
    password_confirmation: z.string(),
    sector: z.string().trim().min(1).max(120).optional(),
  })
  .refine((v) => v.password === v.password_confirmation, {
    message: 'password_confirmation does not match password',
    path: ['password_confirmation'],
  });
export type RegisterInput = z.infer<typeof registerSchema>;

export const loginSchema = z.object({
  email,
  password: z.string().min(1).max(128),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const refreshSchema = z.object({
  refresh_token: z.string().min(1),
});

/** Logout body is optional: without a refresh token every session of the user is revoked. */
export const logoutSchema = z.object({ refresh_token: z.string().min(1).optional() }).default({});
export type LogoutInput = z.infer<typeof logoutSchema>;
export type RefreshInput = z.infer<typeof refreshSchema>;
