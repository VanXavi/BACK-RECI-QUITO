import { loginSchema, logoutSchema, refreshSchema, registerSchema } from './auth.schemas.js';

describe('auth schemas', () => {
  it('normalizes email on register', () => {
    const r = registerSchema.parse({ name: 'Ana', email: '  ANA@Mail.com ', password: '12345678', password_confirmation: '12345678' });
    expect(r.email).toBe('ana@mail.com');
  });
  it('rejects short passwords and bad emails', () => {
    expect(registerSchema.safeParse({ name: 'Ana', email: 'x', password: '12345678', password_confirmation: '12345678' }).success).toBe(false);
    expect(registerSchema.safeParse({ name: 'Ana', email: 'a@b.co', password: '123', password_confirmation: '123' }).success).toBe(false);
    expect(loginSchema.safeParse({ email: 'a@b.co', password: '' }).success).toBe(false);
  });
  it('rejects mismatched password_confirmation', () => {
    expect(
      registerSchema.safeParse({ name: 'Ana', email: 'a@b.co', password: '12345678', password_confirmation: 'other123' }).success,
    ).toBe(false);
  });
  it('refresh requires a token; logout body is optional', () => {
    expect(refreshSchema.safeParse({}).success).toBe(false);
    expect(logoutSchema.parse(undefined)).toEqual({});
    expect(logoutSchema.safeParse({ refresh_token: 'x' }).success).toBe(true);
  });
});
