import { Injectable, NotFoundException, Optional, UnprocessableEntityException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { asc, eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { CacheService } from '../../../core/cache/cache.service.js';
import { getEnv } from '../../../core/config/env.js';
import { recordAudit } from '../../../core/database/audit.js';
import * as schema from '../../../core/database/schema/index.js';
import { appSettings, materialRates, sectorRules } from '../../../core/database/schema/index.js';
import { DEFAULT_RATES, MATERIALS, type MaterialRates } from '../../recycling/utils/delivery-rules.js';
import type {
  CreateSectorRuleInput, UpdatePointsSettingsInput, UpdateSectorRuleInput,
} from '../schemas/settings.schemas.js';
import { matchZone, normalizeText, type SectorRule, type ZoneMatch } from '../utils/sector-zone.js';

type Db = NodePgDatabase<typeof schema>;

export const SETTINGS_CACHE = 'settings';
const TTL_MS = 60_000;
export const DEFAULT_RAIN_MULTIPLIER = 1.1;

export type PointsSettings = { rates: MaterialRates; rainBonusMultiplier: number; redemptionTtlDays: number };

/** Forma pública (API y auditoría): las tarifas van en una lista porque el envelope pasa las claves a minúsculas. */
export function pointsSettingsDto(s: PointsSettings) {
  return {
    rates: MATERIALS.map((material) => ({ material, pointsPerKg: s.rates[material].pointsPerKg, unitWeightKg: s.rates[material].unitWeightKg })),
    rainBonusMultiplier: s.rainBonusMultiplier,
    redemptionTtlDays: s.redemptionTtlDays,
  };
}

/**
 * Configuración editable desde el panel (tarifas por material, multiplicador de lluvia, caducidad de canjes y reglas
 * sector→zona). Las lecturas van a la caché en memoria (60 s) y cada escritura la invalida; sin fila en BD se usan los
 * valores por defecto. Cada escritura deja una fila de auditoría en la misma transacción.
 */
@Injectable()
export class SettingsService {
  constructor(
    @InjectDrizzle() private readonly db: Db,
    @Optional() private readonly cache?: CacheService,
  ) {}

  private cached<T>(key: string, loader: () => Promise<T>): Promise<T> {
    return this.cache ? this.cache.getOrLoad(SETTINGS_CACHE, key, TTL_MS, loader) : loader();
  }

  private invalidate(): Promise<void> {
    return this.cache?.invalidate(SETTINGS_CACHE) ?? Promise.resolve();
  }

  getMaterialRates(): Promise<MaterialRates> {
    return this.cached('rates', async () => {
      const rows = await this.db.select().from(materialRates);
      const rates: MaterialRates = structuredClone(DEFAULT_RATES);
      for (const r of rows) rates[r.material] = { pointsPerKg: Number(r.pointsPerKg), unitWeightKg: Number(r.unitWeightKg) };
      return rates;
    });
  }

  private async setting(key: string): Promise<unknown> {
    const [row] = await this.db.select().from(appSettings).where(eq(appSettings.key, key));
    return row?.value;
  }

  getRainMultiplier(): Promise<number> {
    return this.cached('rain', async () => {
      const v = await this.setting('rain_bonus_multiplier');
      return typeof v === 'number' ? v : DEFAULT_RAIN_MULTIPLIER;
    });
  }

  getRedemptionTtlDays(): Promise<number> {
    return this.cached('ttl', async () => {
      const v = await this.setting('redemption_ttl_days');
      return typeof v === 'number' ? v : getEnv().REDEMPTION_TTL_DAYS;
    });
  }

  async getPointsSettings(): Promise<PointsSettings> {
    const [rates, rainBonusMultiplier, redemptionTtlDays] = await Promise.all([
      this.getMaterialRates(), this.getRainMultiplier(), this.getRedemptionTtlDays(),
    ]);
    return { rates, rainBonusMultiplier, redemptionTtlDays };
  }

  getSectorRules(): Promise<SectorRule[]> {
    return this.cached('rules', async () => {
      const rows = await this.db.select().from(sectorRules).orderBy(asc(sectorRules.position), asc(sectorRules.id));
      return rows.map((r) => ({ id: r.id, zone: r.zone, keyword: r.keyword, position: r.position, enabled: r.enabled }));
    });
  }

  /** Zona del sector y la regla que coincidió (null = sin pistas, CENTRO por defecto). */
  async resolveZone(sector: string | null | undefined): Promise<ZoneMatch> {
    return matchZone(sector, await this.getSectorRules());
  }

  async updatePointsSettings(adminId: number, input: UpdatePointsSettingsInput): Promise<PointsSettings> {
    const before = await this.getPointsSettings();
    await this.db.transaction(async (tx) => {
      const now = new Date();
      for (const r of input.rates) {
        const material = r.material;
        await tx
          .insert(materialRates)
          .values({ material, pointsPerKg: r.points_per_kg.toFixed(2), unitWeightKg: r.unit_weight_kg.toFixed(4) })
          .onConflictDoUpdate({
            target: materialRates.material,
            set: { pointsPerKg: r.points_per_kg.toFixed(2), unitWeightKg: r.unit_weight_kg.toFixed(4), updatedAt: now },
          });
      }
      for (const [key, value] of [['rain_bonus_multiplier', input.rain_bonus_multiplier], ['redemption_ttl_days', input.redemption_ttl_days]] as const) {
        await tx.insert(appSettings).values({ key, value }).onConflictDoUpdate({ target: appSettings.key, set: { value, updatedAt: now } });
      }
      await recordAudit(tx, {
        adminId, action: 'update', entity: 'points_settings', before: pointsSettingsDto(before),
        after: {
          rates: input.rates.map((r) => ({ material: r.material, pointsPerKg: r.points_per_kg, unitWeightKg: r.unit_weight_kg })),
          rainBonusMultiplier: input.rain_bonus_multiplier,
          redemptionTtlDays: input.redemption_ttl_days,
        },
      });
    });
    await this.invalidate();
    return this.getPointsSettings();
  }

  async createSectorRule(adminId: number, input: CreateSectorRuleInput): Promise<SectorRule> {
    const keyword = normalizeText(input.keyword);
    if (keyword.length < 2) throw new UnprocessableEntityException('keyword must contain letters or digits');
    const rule = await this.db.transaction(async (tx) => {
      const last = (await tx.select({ position: sectorRules.position }).from(sectorRules).orderBy(sectorRules.position)).at(-1);
      const [row] = await tx
        .insert(sectorRules)
        .values({ zone: input.zone, keyword, position: input.position ?? (last?.position ?? 0) + 10, enabled: input.enabled ?? true })
        .returning();
      const created = this.toRule(row!);
      await recordAudit(tx, { adminId, action: 'create', entity: 'sector_rule', entityId: created.id, after: created });
      return created;
    });
    await this.invalidate();
    return rule;
  }

  async updateSectorRule(adminId: number, id: number, input: UpdateSectorRuleInput): Promise<SectorRule> {
    const rule = await this.db.transaction(async (tx) => {
      const [existing] = await tx.select().from(sectorRules).where(eq(sectorRules.id, id)).for('update');
      if (!existing) throw new NotFoundException('Sector rule not found');
      const patch: Partial<typeof sectorRules.$inferInsert> = {};
      if (input.zone !== undefined) patch.zone = input.zone;
      if (input.keyword !== undefined) patch.keyword = normalizeText(input.keyword);
      if (input.position !== undefined) patch.position = input.position;
      if (input.enabled !== undefined) patch.enabled = input.enabled;
      const [row] = await tx.update(sectorRules).set(patch).where(eq(sectorRules.id, id)).returning();
      const updated = this.toRule(row!);
      await recordAudit(tx, { adminId, action: 'update', entity: 'sector_rule', entityId: id, before: this.toRule(existing), after: updated });
      return updated;
    });
    await this.invalidate();
    return rule;
  }

  async deleteSectorRule(adminId: number, id: number): Promise<void> {
    await this.db.transaction(async (tx) => {
      const [row] = await tx.delete(sectorRules).where(eq(sectorRules.id, id)).returning();
      if (!row) throw new NotFoundException('Sector rule not found');
      await recordAudit(tx, { adminId, action: 'delete', entity: 'sector_rule', entityId: id, before: this.toRule(row) });
    });
    await this.invalidate();
  }

  private toRule(r: typeof sectorRules.$inferSelect): SectorRule {
    return { id: r.id, zone: r.zone, keyword: r.keyword, position: r.position, enabled: r.enabled };
  }
}
