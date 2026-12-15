import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, type SQL } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../../../core/database/schema/index.js';
import { redemptions, rewards } from '../../../core/database/schema/index.js';

type Db = NodePgDatabase<typeof schema>;

const columns = {
  id: redemptions.id,
  userId: redemptions.userId,
  uniqueUuid: redemptions.uniqueUuid,
  couponCode: redemptions.couponCode,
  qrPayload: redemptions.qrPayload,
  status: redemptions.status,
  pointsSpent: redemptions.pointsSpent,
  usedAt: redemptions.usedAt,
  expiresAt: redemptions.expiresAt,
  createdAt: redemptions.createdAt,
  rewardId: rewards.id,
  rewardBrand: rewards.brand,
  rewardTitle: rewards.title,
  rewardCategory: rewards.category,
  rewardRedemptionType: rewards.redemptionType,
  rewardLogoUrl: rewards.logoUrl,
  rewardTerms: rewards.terms,
};

export type RedemptionView = Awaited<ReturnType<RedemptionsRepository['findById']>>;

@Injectable()
export class RedemptionsRepository {
  constructor(@InjectDrizzle() private readonly db: Db) {}

  private base(where: SQL | undefined) {
    return this.db
      .select(columns)
      .from(redemptions)
      .innerJoin(rewards, eq(rewards.id, redemptions.rewardId))
      .where(where);
  }

  async list(userId: number, filter: { status?: 'ACTIVE' | 'USED' | 'EXPIRED'; rewardId?: number }) {
    return this.base(
      and(
        eq(redemptions.userId, userId),
        filter.status ? eq(redemptions.status, filter.status) : undefined,
        filter.rewardId ? eq(redemptions.rewardId, filter.rewardId) : undefined,
      ),
    ).orderBy(desc(redemptions.createdAt), desc(redemptions.id));
  }

  /** `userId` limita a canjes propios (el validador lo omite). */
  async findById(id: number, userId?: number) {
    const [row] = await this.base(and(eq(redemptions.id, id), userId ? eq(redemptions.userId, userId) : undefined));
    return row ?? null;
  }
}
