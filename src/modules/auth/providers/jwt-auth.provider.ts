import { Injectable } from '@nestjs/common';
import {
  AuthenticationRegistry,
  JwtBearerProvider,
  type JwtClaims,
} from '@nestjs/authentication';
import { UsersRepository, type UserRow } from '../repositories/users.repository.js';

@Injectable()
export class JwtAuthProvider extends JwtBearerProvider<UserRow> {
  constructor(
    private readonly usersRepository: UsersRepository,
    registry: AuthenticationRegistry,
  ) {
    super({ realm: 'reciquito' });
    registry.registerProvider(this, { order: 0 });
  }

  protected async validate({ sub }: JwtClaims): Promise<UserRow | null> {
    const id = Number(sub);
    if (!sub || !Number.isInteger(id)) return null;
    return this.usersRepository.findById(id);
  }
}
