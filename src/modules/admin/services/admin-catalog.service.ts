import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { asc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { recordAudit } from '../../../core/database/audit.js';
import * as schema from '../../../core/database/schema/index.js';
import { recyclingStations, rewards } from '../../../core/database/schema/index.js';
import { StationsRepository } from '../../recycling/repositories/stations.repository.js';
import { RewardsRepository } from '../../rewards/repositories/rewards.repository.js';
import type { CreateRewardInput, CreateStationInput, UpdateRewardInput, UpdateStationInput } from '../schemas/admin.schemas.js';

type Db = NodePgDatabase<typeof schema>;
type StationRow = typeof recyclingStations.$inferSelect;
type RewardRow = typeof rewards.$inferSelect;

const num = (v: string | null) => (v === null ? null : Number(v));
const uniqueViolation = (e: unknown) =>
  (e as { code?: string }).code === '23505' || (e as { cause?: { code?: string } }).cause?.code === '23505';

export const stationDto = (s: StationRow) => ({
  id: s.id, code: s.code, name: s.name, zone: s.zone, address: s.address,
  latitude: Number(s.latitude), longitude: Number(s.longitude), status: s.status,
  fillPercentage: s.fillPercentage, acceptedMaterials: s.acceptedMaterials, schedule: s.schedule, createdAt: s.createdAt,
});

export const rewardDto = (r: RewardRow) => ({
  id: r.id, brand: r.brand, title: r.title, subtitle: r.subtitle, category: r.category, pointsCost: r.pointsCost,
  originalPrice: num(r.originalPrice), promoPrice: num(r.promoPrice), redemptionType: r.redemptionType,
  imageUrl: r.imageUrl, logoUrl: r.logoUrl, terms: r.terms, locations: r.locations, isActive: r.isActive, createdAt: r.createdAt,
});

const money = (v: number | null | undefined) => (v === undefined ? undefined : v === null ? null : v.toFixed(2));

/** Altas y cambios de estaciones y recompensas desde el panel: transaccionales, auditados y con la caché invalidada. */
@Injectable()
export class AdminCatalogService {
  constructor(
    @InjectDrizzle() private readonly db: Db,
    private readonly stationsRepo: StationsRepository,
    private readonly rewardsRepo: RewardsRepository,
  ) {}

  async listStations() {
    const rows = await this.db.select().from(recyclingStations).orderBy(asc(recyclingStations.code));
    return rows.map(stationDto);
  }

  async createStation(adminId: number, input: CreateStationInput) {
    try {
      const created = await this.db.transaction(async (tx) => {
        const [row] = await tx.insert(recyclingStations).values({
          code: input.code, name: input.name, zone: input.zone, address: input.address,
          latitude: input.latitude.toFixed(7), longitude: input.longitude.toFixed(7),
          status: input.status, fillPercentage: input.fill_percentage,
          acceptedMaterials: input.accepted_materials, schedule: input.schedule ?? null,
        }).returning();
        await recordAudit(tx, { adminId, action: 'create', entity: 'station', entityId: row!.id, after: stationDto(row!) });
        return row!;
      });
      await this.stationsRepo.invalidate();
      return stationDto(created);
    } catch (error) {
      if (uniqueViolation(error)) throw new ConflictException('Station code already exists');
      throw error;
    }
  }

  async updateStation(adminId: number, id: number, input: UpdateStationInput) {
    const updated = await this.db.transaction(async (tx) => {
      const [before] = await tx.select().from(recyclingStations).where(eq(recyclingStations.id, id)).for('update');
      if (!before) throw new NotFoundException('Station not found');
      const patch: Partial<typeof recyclingStations.$inferInsert> = {};
      if (input.name !== undefined) patch.name = input.name;
      if (input.zone !== undefined) patch.zone = input.zone;
      if (input.address !== undefined) patch.address = input.address;
      if (input.latitude !== undefined) patch.latitude = input.latitude.toFixed(7);
      if (input.longitude !== undefined) patch.longitude = input.longitude.toFixed(7);
      if (input.status !== undefined) patch.status = input.status;
      if (input.fill_percentage !== undefined) patch.fillPercentage = input.fill_percentage;
      if (input.accepted_materials !== undefined) patch.acceptedMaterials = input.accepted_materials;
      if (input.schedule !== undefined) patch.schedule = input.schedule;
      const [row] = await tx.update(recyclingStations).set(patch).where(eq(recyclingStations.id, id)).returning();
      await recordAudit(tx, { adminId, action: 'update', entity: 'station', entityId: id, before: stationDto(before), after: stationDto(row!) });
      return row!;
    });
    await this.stationsRepo.invalidate();
    return stationDto(updated);
  }

  async listRewards() {
    const rows = await this.db.select().from(rewards).orderBy(asc(rewards.id));
    return rows.map(rewardDto);
  }

  async createReward(adminId: number, input: CreateRewardInput) {
    const created = await this.db.transaction(async (tx) => {
      const [row] = await tx.insert(rewards).values({
        brand: input.brand, title: input.title, subtitle: input.subtitle ?? null, category: input.category,
        pointsCost: input.points_cost, originalPrice: money(input.original_price) ?? null, promoPrice: money(input.promo_price) ?? null,
        redemptionType: input.redemption_type, imageUrl: input.image_url ?? null, logoUrl: input.logo_url ?? null,
        terms: input.terms ?? null, locations: input.locations ?? [], isActive: input.is_active ?? true,
      }).returning();
      await recordAudit(tx, { adminId, action: 'create', entity: 'reward', entityId: row!.id, after: rewardDto(row!) });
      return row!;
    });
    await this.rewardsRepo.invalidate();
    return rewardDto(created);
  }

  async updateReward(adminId: number, id: number, input: UpdateRewardInput) {
    const updated = await this.db.transaction(async (tx) => {
      const [before] = await tx.select().from(rewards).where(eq(rewards.id, id)).for('update');
      if (!before) throw new NotFoundException('Reward not found');
      const patch: Partial<typeof rewards.$inferInsert> = {};
      if (input.brand !== undefined) patch.brand = input.brand;
      if (input.title !== undefined) patch.title = input.title;
      if (input.subtitle !== undefined) patch.subtitle = input.subtitle;
      if (input.category !== undefined) patch.category = input.category;
      if (input.points_cost !== undefined) patch.pointsCost = input.points_cost;
      if (input.original_price !== undefined) patch.originalPrice = money(input.original_price);
      if (input.promo_price !== undefined) patch.promoPrice = money(input.promo_price);
      if (input.redemption_type !== undefined) patch.redemptionType = input.redemption_type;
      if (input.image_url !== undefined) patch.imageUrl = input.image_url;
      if (input.logo_url !== undefined) patch.logoUrl = input.logo_url;
      if (input.terms !== undefined) patch.terms = input.terms;
      if (input.locations !== undefined) patch.locations = input.locations;
      if (input.is_active !== undefined) patch.isActive = input.is_active;
      const [row] = await tx.update(rewards).set(patch).where(eq(rewards.id, id)).returning();
      await recordAudit(tx, { adminId, action: 'update', entity: 'reward', entityId: id, before: rewardDto(before), after: rewardDto(row!) });
      return row!;
    });
    await this.rewardsRepo.invalidate();
    return rewardDto(updated);
  }
}
