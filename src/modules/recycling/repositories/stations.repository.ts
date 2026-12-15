import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, eq, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../../../core/database/schema/index.js';
import { recyclingStations } from '../../../core/database/schema/index.js';

type Db = NodePgDatabase<typeof schema>;
export type StationRow = typeof recyclingStations.$inferSelect;
export type StationWithDistance = StationRow & { distanceKm: number | null };

@Injectable()
export class StationsRepository {
  constructor(@InjectDrizzle() private readonly db: Db) {}

  /** Lista estaciones; con coordenadas calcula la distancia Haversine en SQL y ordena por cercanía. */
  async list(filter: {
    zone?: StationRow['zone'];
    status?: StationRow['status'];
    lat?: number;
    lng?: number;
    radiusKm?: number;
  }): Promise<StationWithDistance[]> {
    const hasPoint = filter.lat !== undefined && filter.lng !== undefined;
    const distance = hasPoint
      ? sql<number>`round((6371 * acos(least(1, greatest(-1,
          cos(radians(${filter.lat})) * cos(radians(${recyclingStations.latitude}::float8))
          * cos(radians(${recyclingStations.longitude}::float8) - radians(${filter.lng}))
          + sin(radians(${filter.lat})) * sin(radians(${recyclingStations.latitude}::float8))))))::numeric, 2)::float8`
      : sql<null>`null`;

    const rows = await this.db
      .select({ station: recyclingStations, distanceKm: distance })
      .from(recyclingStations)
      .where(
        and(
          filter.zone ? eq(recyclingStations.zone, filter.zone) : undefined,
          filter.status ? eq(recyclingStations.status, filter.status) : undefined,
        ),
      )
      .orderBy(...(hasPoint ? [asc(distance), asc(recyclingStations.id)] : [asc(recyclingStations.id)]));
    const result = rows.map((r) => ({ ...r.station, distanceKm: r.distanceKm === null ? null : Number(r.distanceKm) }));
    // El radio se aplica sobre la distancia ya redondeada que ve el cliente.
    return filter.radiusKm === undefined
      ? result
      : result.filter((r) => r.distanceKm !== null && r.distanceKm <= filter.radiusKm!);
  }

  async findById(id: number): Promise<StationRow | null> {
    const [row] = await this.db.select().from(recyclingStations).where(eq(recyclingStations.id, id));
    return row ?? null;
  }
}
