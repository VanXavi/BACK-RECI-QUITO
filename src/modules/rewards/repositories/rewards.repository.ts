import { Injectable, Optional } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, desc, eq, gt, inArray, isNull, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { CacheService } from '../../../core/cache/cache.service.js';
import * as schema from '../../../core/database/schema/index.js';
import { redemptions, rewards } from '../../../core/database/schema/index.js';

type Db = NodePgDatabase<typeof schema>;
export const CATALOG_CACHE = 'rewards';
export type RewardRow = typeof rewards.$inferSelect;

/** Un canje ACTIVO vencido deja de contar aunque el job de caducidad aún no lo haya marcado EXPIRED. */
const notExpired = () => or(isNull(redemptions.expiresAt), gt(redemptions.expiresAt, new Date()));

@Injectable()
export class RewardsRepository {
  /** `cache` es opcional: sin él (tests unitarios/integración) cada lectura va a la base. */
  constructor(
    @InjectDrizzle() private readonly db: Db,
    @Optional() private readonly cache?: CacheService,
  ) {}

  /** Catálogo activo: global, casi estático y muy leído (catálogo + dashboard) → caché de 60 s. */
  async listActive(category?: RewardRow['category']): Promise<RewardRow[]> {
    const load = () => this.queryActive(category);
    return this.cache ? this.cache.getOrLoad(CATALOG_CACHE, category ?? 'all', 60_000, load) : load();
  }

  /** Llamar tras cambiar el catálogo (futuro panel admin); mientras tanto basta el TTL. */
  invalidate(): Promise<void> {
    return this.cache?.invalidate(CATALOG_CACHE) ?? Promise.resolve();
  }

  private async queryActive(category?: RewardRow['category']): Promise<RewardRow[]> {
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
      .where(and(eq(redemptions.userId, userId), eq(redemptions.status, 'ACTIVE'), notExpired(), inArray(redemptions.rewardId, rewardIds)))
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
      .where(and(eq(redemptions.userId, userId), eq(redemptions.rewardId, rewardId), eq(redemptions.status, 'ACTIVE'), notExpired()))
      .orderBy(desc(redemptions.createdAt), desc(redemptions.id));
  }
}
