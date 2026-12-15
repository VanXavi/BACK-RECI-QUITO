import { Injectable, Logger } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { Cron } from '@nestjs/schedule';
import { and, eq, lt, notExists, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../../../core/database/schema/index.js';
import { idempotencyKeys, redemptions, refreshTokens, revokedRefreshFamilies } from '../../../core/database/schema/index.js';

type Db = NodePgDatabase<typeof schema>;

const TIME_ZONE = 'America/Guayaquil';
const IDEMPOTENCY_TTL_MS = 24 * 3600_000;

/**
 * Mantenimiento periódico **dentro del proceso** (instancia única, sin Redis ni colas).
 * Cada tarea es idempotente y un UPDATE/DELETE atómico, así que un solape o un reinicio a mitad no causa daño.
 * Los métodos públicos devuelven las filas afectadas para poder probarlos sin esperar al cron.
 * Si algún día hay varias instancias, todas ejecutarían las tareas: habría que añadir un lock (`@nestjs/locks`).
 */
@Injectable()
export class MaintenanceService {
  private readonly logger = new Logger(MaintenanceService.name);

  constructor(@InjectDrizzle() private readonly db: Db) {}

  /** Marca EXPIRED los canjes ACTIVE vencidos. Los PUNTOS no se devuelven. */
  async expireRedemptions(now = new Date()): Promise<number> {
    const rows = await this.db
      .update(redemptions)
      .set({ status: 'EXPIRED' })
      .where(and(eq(redemptions.status, 'ACTIVE'), lt(redemptions.expiresAt, now)))
      .returning({ id: redemptions.id });
    return rows.length;
  }

  /**
   * Borra refresh tokens cuya familia ya expiró (no se pueden usar) y las familias revocadas sin tokens
   * (sin token que presentar, el registro de revocación ya no protege nada).
   */
  async purgeExpiredTokens(now = new Date()): Promise<{ tokens: number; families: number }> {
    const tokens = await this.db
      .delete(refreshTokens)
      .where(lt(refreshTokens.familyExpiresAt, now))
      .returning({ id: refreshTokens.id });
    const families = await this.db
      .delete(revokedRefreshFamilies)
      .where(
        notExists(
          this.db.select({ one: sql`1` }).from(refreshTokens).where(eq(refreshTokens.familyId, revokedRefreshFamilies.familyId)),
        ),
      )
      .returning({ familyId: revokedRefreshFamilies.familyId });
    return { tokens: tokens.length, families: families.length };
  }

  /** Las claves de idempotencia solo sirven para reintentos inmediatos: se conservan 24 h. */
  async purgeIdempotencyKeys(now = new Date()): Promise<number> {
    const rows = await this.db
      .delete(idempotencyKeys)
      .where(lt(idempotencyKeys.createdAt, new Date(now.getTime() - IDEMPOTENCY_TTL_MS)))
      .returning({ key: idempotencyKeys.key });
    return rows.length;
  }

  @Cron('0 * * * *', { name: 'expire-redemptions', timeZone: TIME_ZONE })
  async runExpireRedemptions(): Promise<void> {
    await this.job('expire-redemptions', async () => ({ expired: await this.expireRedemptions() }));
  }

  @Cron('30 3 * * *', { name: 'purge-tokens', timeZone: TIME_ZONE })
  async runPurgeTokens(): Promise<void> {
    await this.job('purge-tokens', () => this.purgeExpiredTokens());
  }

  @Cron('40 3 * * *', { name: 'purge-idempotency-keys', timeZone: TIME_ZONE })
  async runPurgeIdempotencyKeys(): Promise<void> {
    await this.job('purge-idempotency-keys', async () => ({ deleted: await this.purgeIdempotencyKeys() }));
  }

  /** Un fallo nunca debe tumbar el proceso ni dejar de programar la siguiente ejecución. */
  private async job(name: string, run: () => Promise<Record<string, number>>): Promise<void> {
    const started = Date.now();
    try {
      const result = await run();
      const summary = Object.entries(result).map(([k, v]) => `${k}=${v}`).join(' ');
      const message = `Job ${name} done ${summary} in ${Date.now() - started}ms`;
      if (Object.values(result).some((v) => v > 0)) this.logger.log(message);
      else this.logger.debug(message);
    } catch (error) {
      this.logger.error(`Job ${name} failed`, error instanceof Error ? error.stack : String(error));
    }
  }
}
