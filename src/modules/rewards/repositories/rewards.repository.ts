import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../../../core/database/schema/index.js';
import { redemptions, rewards } from '../../../core/database/schema/index.js';

type Db = NodePgDatabase<typeof schema>;
export type RewardRow = typeof rewards.$inferSelect;

@Injectable()
export class RewardsRepository {
  constructor(@InjectDrizzle() private readonly db: Db) {}

  async listActive(category?: RewardRow['category']): Promise<RewardRow[]> {
    return this.db
      .select()
      .from(rewards)
      .where(and(eq(rewards.isActive, true), category ? eq(rewards.category, category) : undefined))
      .orderBy(asc(rewards.pointsCost), asc(rewards.id));
  }

  async findActive(id: number): Promise<RewardRow | null> {
    const [row] = await this.db.select().from(rewards).where(and(eq(rewards.id, id), eq(rewards.isActive, true)));
    return row ?? null;
  }

  /** Cupones/QR ACTIVOS del usuario por recompensa: `Map<reward_id, cantidad>`. */
  async activeCounts(userId: number, rewardIds: number[]): Promise<Map<number, number>> {
    if (!rewardIds.length) return new Map();
    const rows = await this.db
      .select({ rewardId: redemptions.rewardId, count: sql<number>`count(*)::int` })
      .from(redemptions)
      .where(and(eq(redemptions.userId, userId), eq(redemptions.status, 'ACTIVE'), inArray(redemptions.rewardId, rewardIds)))
      .groupBy(redemptions.rewardId);
    return new Map(rows.map((r) => [r.rewardId, r.count]));
  }

  async activeRedemptions(userId: number, rewardId: number) {
    return this.db
      .select({
        id: redemptions.id,
        uniqueUuid: redemptions.uniqueUuid,
        qrPayload: redemptions.qrPayload,
        couponCode: redemptions.couponCode,
        status: redemptions.status,
        pointsSpent: redemptions.pointsSpent,
        expiresAt: redemptions.expiresAt,
        createdAt: redemptions.createdAt,
      })
      .from(redemptions)
      .where(and(eq(redemptions.userId, userId), eq(redemptions.rewardId, rewardId), eq(redemptions.status, 'ACTIVE')))
      .orderBy(desc(redemptions.createdAt), desc(redemptions.id));
  }
}
