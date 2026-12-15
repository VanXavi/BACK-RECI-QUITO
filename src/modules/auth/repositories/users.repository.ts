import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../../../core/database/schema/index.js';
import { users } from '../../../core/database/schema/index.js';

type Db = NodePgDatabase<typeof schema>;
export type UserRow = typeof users.$inferSelect;

@Injectable()
export class UsersRepository {
  constructor(@InjectDrizzle() private readonly db: Db) {}

  async findById(id: number): Promise<UserRow | null> {
    const [row] = await this.db.select().from(users).where(eq(users.id, id));
    return row ?? null;
  }

  async findByEmail(email: string): Promise<UserRow | null> {
    const [row] = await this.db.select().from(users).where(eq(users.email, email));
    return row ?? null;
  }

  async create(data: { name: string; email: string; password: string; sector?: string }): Promise<UserRow> {
    const [row] = await this.db.insert(users).values(data).returning();
    return row!;
  }

  async update(
    id: number,
    data: Partial<Pick<UserRow, 'name' | 'sector' | 'password'>>,
  ): Promise<UserRow | null> {
    const [row] = await this.db
      .update(users)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();
    return row ?? null;
  }
}
