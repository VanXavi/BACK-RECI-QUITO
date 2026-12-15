import { ConflictException, Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { PasswordHasher, TokenService } from '@nestjs/authentication';
import type { LoginInput, RegisterInput } from '../schemas/auth.schemas.js';
import { UsersRepository, type UserRow } from '../repositories/users.repository.js';

export type PublicUser = Pick<UserRow, 'id' | 'name' | 'email' | 'sector' | 'pointsBalance'> & { isAdmin: boolean };

export function toPublicUser(user: UserRow): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    sector: user.sector,
    pointsBalance: user.pointsBalance,
    isAdmin: user.isAdmin === true,
  };
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly users: UsersRepository,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenService,
  ) {}

  async register(input: RegisterInput) {
    if (await this.users.findByEmail(input.email)) {
      throw new ConflictException('Email already registered');
    }
    const user = await this.users
      .create({
        name: input.name,
        email: input.email,
        sector: input.sector,
        password: await this.hasher.hash(input.password),
      })
      .catch((error: unknown) => {
        // Unique violation from a concurrent registration.
        if ((error as { code?: string; cause?: { code?: string } })?.code === '23505'
          || (error as { cause?: { code?: string } })?.cause?.code === '23505') {
          throw new ConflictException('Email already registered');
        }
        throw error;
      });
    const tokens = await this.tokens.issue(String(user.id), { method: 'password' });
    this.logger.log(`User registered user=${user.id}`);
    return { ...tokens, tokenType: 'Bearer' as const, user: toPublicUser(user) };
  }

  async login(input: LoginInput) {
    const user = await this.users.findByEmail(input.email);
    // verify() runs a dummy hash when the user is missing: no email enumeration by timing.
    const ok = await this.hasher.verify(input.password, user?.password);
    if (!user || !ok) {
      // Sin email en el log: evita volcar credenciales mal tecleadas (a veces son contraseñas).
      this.logger.warn(`Login failed reason=${user ? 'bad_password' : 'unknown_user'}${user ? ` user=${user.id}` : ''}`);
      throw new UnauthorizedException('Invalid email or password');
    }
    if (this.hasher.needsRehash(user.password)) {
      await this.users.update(user.id, { password: await this.hasher.hash(input.password) });
    }
    const tokens = await this.tokens.issue(String(user.id), { method: 'password' });
    return { ...tokens, tokenType: 'Bearer' as const, user: toPublicUser(user) };
  }

  async refresh(refreshToken: string) {
    return { ...(await this.tokens.refresh(refreshToken)), tokenType: 'Bearer' as const };
  }

  /** With a refresh token only that session is revoked; without one, every session of the user. */
  async logout(userId: number, refreshToken?: string): Promise<void> {
    this.logger.log(`Logout user=${userId} scope=${refreshToken ? 'session' : 'all'}`);
    if (refreshToken) await this.tokens.revoke(refreshToken);
    else await this.tokens.revokeAll(String(userId));
  }
}
