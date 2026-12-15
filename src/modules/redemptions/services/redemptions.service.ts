import { createHash, randomUUID } from 'node:crypto';
import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq, gt, isNull, or } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { getEnv } from '../../../core/config/env.js';
import { SettingsService } from '../../settings/services/settings.service.js';
import * as schema from '../../../core/database/schema/index.js';
import { idempotencyKeys, pointTransactions, redemptions, rewards, users } from '../../../core/database/schema/index.js';
import type { UserRow } from '../../auth/repositories/users.repository.js';
import type { ValidatorPrincipal } from '../providers/validator-key.provider.js';
import { RedemptionsRepository, type RedemptionView } from '../repositories/redemptions.repository.js';
import type { ListRedemptionsQuery } from '../schemas/redemptions.schemas.js';
import { buildQrPayload, couponSignature, generateCouponCode, qrSignature } from '../utils/codes.js';

type Db = NodePgDatabase<typeof schema>;

export type RedeemResult = {
  redemptionId: number; uniqueUuid: string; rewardTitle: string; redemptionType: string;
  qrPayload: string | null; couponCode: string | null; status: string; pointsSpent: number; newPointsBalance: number;
};

const uniqueViolation = (e: unknown) =>
  (e as { code?: string }).code === '23505' || (e as { cause?: { code?: string } }).cause?.code === '23505';

const MAX_ATTEMPTS = 4;

export function toRedemptionDto(r: NonNullable<RedemptionView>) {
  return {
    id: r.id,
    uniqueUuid: r.uniqueUuid,
    reward: {
      id: r.rewardId, brand: r.rewardBrand, title: r.rewardTitle, category: r.rewardCategory,
      redemptionType: r.rewardRedemptionType, logoUrl: r.rewardLogoUrl, terms: r.rewardTerms,
    },
    qrPayload: r.qrPayload,
    couponCode: r.couponCode,
    status: r.status,
    pointsSpent: r.pointsSpent,
    usedAt: r.usedAt,
    expiresAt: r.expiresAt,
    createdAt: r.createdAt,
  };
}

@Injectable()
export class RedemptionsService {
  private readonly logger = new Logger(RedemptionsService.name);

  constructor(
    @InjectDrizzle() private readonly db: Db,
    private readonly repo: RedemptionsRepository,
    private readonly settings: SettingsService,
  ) {}

  /**
   * Canje atómico. Bloquea al usuario (`SELECT ... FOR UPDATE`) para que dos taps seguidos se serialicen:
   * el saldo nunca queda negativo, nunca se descuenta dos veces y cada petición genera su propio UUID y código.
   * La misma recompensa puede canjearse N veces mientras alcance el saldo.
   */
  async redeem(user: UserRow, rewardId: number, idempotencyKey?: string): Promise<RedeemResult> {
    const ttlDays = await this.settings.getRedemptionTtlDays();
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.redeemOnce(user, rewardId, ttlDays, idempotencyKey);
      } catch (error) {
        // Colisión (astronómicamente rara) del código alfanumérico con otro usuario: reintentar con otro.
        if (uniqueViolation(error) && attempt < MAX_ATTEMPTS) continue;
        throw error;
      }
    }
  }

  private async redeemOnce(user: UserRow, rewardId: number, ttlDays: number, idempotencyKey?: string): Promise<RedeemResult> {
    const secret = getEnv().AUTH_SECRET;
    const requestHash = createHash('sha256').update(`redeem:${rewardId}`).digest('hex');
    return this.db.transaction(async (tx) => {
      const [locked] = await tx.select().from(users).where(eq(users.id, user.id)).for('update');
      if (!locked) throw new NotFoundException('User not found');

      // Con el usuario bloqueado, dos peticiones con la misma clave se serializan: la segunda ve la respuesta guardada.
      if (idempotencyKey) {
        const [saved] = await tx
          .select()
          .from(idempotencyKeys)
          .where(and(eq(idempotencyKeys.userId, user.id), eq(idempotencyKeys.key, idempotencyKey)));
        if (saved) {
          if (saved.requestHash !== requestHash) {
            throw new UnprocessableEntityException('Idempotency-Key was already used with a different request');
          }
          this.logger.log(`Redemption replayed key=${idempotencyKey} user=${user.id}`);
          return saved.response as RedeemResult;
        }
      }

      const [reward] = await tx.select().from(rewards).where(and(eq(rewards.id, rewardId), eq(rewards.isActive, true)));
      if (!reward) throw new NotFoundException('Reward not found');
      if (locked.pointsBalance < reward.pointsCost) {
        this.logger.debug(`Redeem refused: insufficient points user=${user.id} reward=${rewardId}`);
        throw new UnprocessableEntityException(
          `Insufficient points: you have ${locked.pointsBalance} and this reward costs ${reward.pointsCost}`,
        );
      }

      const uniqueUuid = randomUUID();
      let couponCode: string | null = null;
      if (reward.redemptionType === 'COUPON_CODE') {
        do {
          couponCode = generateCouponCode();
        } while ((await tx.select({ id: redemptions.id }).from(redemptions).where(eq(redemptions.couponCode, couponCode))).length > 0);
      }

      // El id real entra en la firma, por eso se inserta primero y se firma después (misma transacción).
      const [row] = await tx
        .insert(redemptions)
        .values({
          userId: user.id, rewardId, uniqueUuid, couponCode, qrSignature: 'pending', pointsSpent: reward.pointsCost,
          expiresAt: new Date(Date.now() + ttlDays * 86_400_000),
        })
        .returning();
      const id = row!.id;

      const isQr = reward.redemptionType === 'QR_TICKET';
      const qrPayload = isQr ? buildQrPayload(secret, id, uniqueUuid) : null;
      const signature = isQr ? qrSignature(secret, id, uniqueUuid) : couponSignature(secret, id, uniqueUuid, couponCode!);
      await tx.update(redemptions).set({ qrPayload, qrSignature: signature }).where(eq(redemptions.id, id));

      const newBalance = locked.pointsBalance - reward.pointsCost;
      await tx.insert(pointTransactions).values({
        userId: user.id, type: 'SPEND_REDEMPTION', amount: -reward.pointsCost, balanceAfter: newBalance,
        referenceType: 'redemption', referenceId: id,
      });
      await tx.update(users).set({ pointsBalance: newBalance, updatedAt: new Date() }).where(eq(users.id, user.id));

      this.logger.log(`Redemption created id=${id} user=${user.id} reward=${rewardId} type=${reward.redemptionType} points=${reward.pointsCost}`);
      const result = {
        redemptionId: id,
        uniqueUuid,
        rewardTitle: reward.title,
        redemptionType: reward.redemptionType,
        qrPayload,
        couponCode,
        status: row!.status,
        pointsSpent: reward.pointsCost,
        newPointsBalance: newBalance,
      };
      if (idempotencyKey) {
        // Misma transacción que el canje: o se guardan ambos o ninguno.
        await tx.insert(idempotencyKeys).values({
          userId: user.id, key: idempotencyKey, requestHash, statusCode: 201, response: result,
        });
      }
      return result;
    });
  }

  async list(user: UserRow, query: ListRedemptionsQuery) {
    const rows = await this.repo.list(user.id, { status: query.status, rewardId: query.reward_id });
    return rows.map(toRedemptionDto);
  }

  async get(user: UserRow, id: number) {
    const row = await this.repo.findById(id, user.id);
    if (!row) throw new NotFoundException('Redemption not found');
    return toRedemptionDto(row);
  }

  /**
   * Marca el canje como consumido. Idempotencia estricta: el `UPDATE ... WHERE status = 'ACTIVE'` es atómico,
   * así que de dos escaneos simultáneos solo uno gana y el otro recibe 409.
   * El dueño solo puede marcar los suyos; el validador (`X-Validator-Key`) cualquiera.
   */
  async markUsed(principal: UserRow | ValidatorPrincipal, id: number) {
    const ownerId = 'validator' in principal ? undefined : principal.id;
    const now = new Date();

    const updated = await this.db
      .update(redemptions)
      .set({ status: 'USED', usedAt: now })
      .where(
        and(
          eq(redemptions.id, id),
          ownerId ? eq(redemptions.userId, ownerId) : undefined,
          eq(redemptions.status, 'ACTIVE'),
          or(isNull(redemptions.expiresAt), gt(redemptions.expiresAt, now)),
        ),
      )
      .returning({ id: redemptions.id });

    const row = await this.repo.findById(id, ownerId);
    if (!row) throw new NotFoundException('Redemption not found');
    if (updated.length === 0) {
      this.logger.warn(`Mark-used refused id=${id} status=${row.status} by=${ownerId ? `user=${ownerId}` : 'validator'}`);
      const lapsed = row.status === 'ACTIVE' && row.expiresAt && row.expiresAt <= now;
      const why = row.status === 'USED'
        ? `already used at ${row.usedAt?.toISOString()}`
        : lapsed ? `expired at ${row.expiresAt!.toISOString()}` : `not active (${row.status})`;
      throw new ConflictException(`Redemption ${why}`);
    }
    this.logger.log(`Redemption used id=${id} by=${ownerId ? `user=${ownerId}` : 'validator'}`);
    return toRedemptionDto(row);
  }
}
