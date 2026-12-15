import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, exists, inArray, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../../../core/database/schema/index.js';
import { deliveries, deliveryItems, recyclingStations } from '../../../core/database/schema/index.js';

type Db = NodePgDatabase<typeof schema>;

@Injectable()
export class DeliveriesRepository {
  constructor(@InjectDrizzle() private readonly db: Db) {}

  /** Historial paginado del usuario (más recientes primero); `material` filtra entregas que lo incluyen. */
  async listForUser(userId: number, opts: { page: number; perPage: number; material?: 'PET' | 'ALUMINUM' | 'CARDBOARD' }) {
    const where = and(
      eq(deliveries.userId, userId),
      opts.material
        ? exists(
            this.db
              .select({ one: sql`1` })
              .from(deliveryItems)
              .where(and(eq(deliveryItems.deliveryId, deliveries.id), eq(deliveryItems.material, opts.material))),
          )
        : undefined,
    );

    const [{ total }] = (await this.db.select({ total: sql<number>`count(*)::int` }).from(deliveries).where(where)) as [
      { total: number },
    ];
    const rows = await this.db
      .select({ delivery: deliveries, stationName: recyclingStations.name, stationCode: recyclingStations.code })
      .from(deliveries)
      .innerJoin(recyclingStations, eq(recyclingStations.id, deliveries.stationId))
      .where(where)
      .orderBy(desc(deliveries.createdAt), desc(deliveries.id))
      .limit(opts.perPage)
      .offset((opts.page - 1) * opts.perPage);

    const ids = rows.map((r) => r.delivery.id);
    const items = ids.length
      ? await this.db.select().from(deliveryItems).where(inArray(deliveryItems.deliveryId, ids)).orderBy(deliveryItems.id)
      : [];

    return {
      total,
      rows: rows.map((r) => ({
        id: r.delivery.id,
        stationId: r.delivery.stationId,
        stationName: r.stationName,
        stationCode: r.stationCode,
        totalWeightKg: Number(r.delivery.totalWeightKg),
        containersDiverted: r.delivery.containersDiverted,
        pointsEarned: r.delivery.pointsEarned,
        rainBonusApplied: r.delivery.rainBonusApplied,
        createdAt: r.delivery.createdAt,
        items: items
          .filter((i) => i.deliveryId === r.delivery.id)
          .map((i) => ({ material: i.material, units: i.units, weightKg: Number(i.weightKg) })),
      })),
    };
  }
}
