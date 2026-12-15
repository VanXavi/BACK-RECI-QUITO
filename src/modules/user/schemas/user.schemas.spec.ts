import { updateProfileSchema } from './user.schemas.js';

describe('updateProfileSchema', () => {
  it('requires current_password with newPassword and at least one field', () => {
    expect(updateProfileSchema.safeParse({ new_password: '12345678', new_password_confirmation: '12345678' }).success).toBe(false);
    expect(updateProfileSchema.safeParse({}).success).toBe(false);
    expect(updateProfileSchema.safeParse({ name: 'Nuevo' }).success).toBe(true);
    expect(
      updateProfileSchema.safeParse({ current_password: 'x', new_password: '12345678', new_password_confirmation: '12345678' }).success,
    ).toBe(true);
  });
});
