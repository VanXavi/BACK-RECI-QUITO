import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { getEnv } from '../../../core/config/env.js';
import * as schema from '../../../core/database/schema/index.js';
import {
  deliveries,
  deliveryItems,
  pointTransactions,
  recyclingStations,
  users,
} from '../../../core/database/schema/index.js';
import type { UserRow } from '../../auth/repositories/users.repository.js';
import { SettingsService } from '../../settings/services/settings.service.js';
import { PluvialBonusProvider } from '../providers/pluvial-bonus.provider.js';
import { DeliveriesRepository } from '../repositories/deliveries.repository.js';
import type { CreateDeliveryInput, ListDeliveriesQuery } from '../schemas/recycling.schemas.js';
import { calculateDelivery, round2 } from '../utils/delivery-rules.js';
import { verifySessionToken } from '../utils/session-token.js';

type Db = NodePgDatabase<typeof schema>;

const isUniqueViolation = (e: unknown) =>
  (e as { code?: string }).code === '23505' || (e as { cause?: { code?: string } }).cause?.code === '23505';

@Injectable()
export class DeliveriesService {
  private readonly logger = new Logger(DeliveriesService.name);

  constructor(
    @InjectDrizzle() private readonly db: Db,
    private readonly repo: DeliveriesRepository,
    private readonly pluvial: PluvialBonusProvider,
    private readonly settings: SettingsService,
  ) {}

  /**
   * Registra una entrega de forma atómica: bloquea al usuario (`FOR UPDATE`), crea entrega + ítems,
   * asienta `point_transactions` (EARN_DELIVERY y, si aplica, EARN_RAIN_BONUS) y actualiza los acumulados.
   */
  async create(user: UserRow, input: CreateDeliveryInput) {
    const [station] = await this.db.select().from(recyclingStations).where(eq(recyclingStations.id, input.station_id));
    if (!station) throw new NotFoundException('Station not found');

    const session = verifySessionToken(getEnv().AUTH_SECRET, input.qr_session_token);
    if (!session) {
      this.logger.warn(`Invalid qr_session_token user=${user.id} station=${station.code}`);
      throw new UnprocessableEntityException('Invalid qr_session_token');
    }
    if (session.stationCode !== station.code) {
      throw new UnprocessableEntityException('qr_session_token does not belong to this station');
    }
    if (station.status !== 'ONLINE') throw new ConflictException(`Station is ${station.status} and not accepting deliveries`);

    const rejected = input.items.filter((i) => !station.acceptedMaterials.includes(i.material));
    if (rejected.length) {
      throw new UnprocessableEntityException(`Station does not accept: ${rejected.map((i) => i.material).join(', ')}`);
    }

    const multiplier = await this.pluvial.multiplierFor(user.sector);
    const calc = calculateDelivery(input.items, multiplier, await this.settings.getMaterialRates());

    try {
      return await this.db.transaction(async (tx) => {
        const [locked] = await tx.select().from(users).where(eq(users.id, user.id)).for('update');
        if (!locked) throw new NotFoundException('User not found');

        const [delivery] = await tx
          .insert(deliveries)
          .values({
            userId: user.id,
            stationId: station.id,
            qrSessionToken: input.qr_session_token,
            totalWeightKg: calc.totalWeightKg.toFixed(2),
            containersDiverted: calc.containersDiverted,
            pointsEarned: calc.pointsEarned,
            rainBonusApplied: calc.rainBonusApplied,
          })
          .returning();

        await tx.insert(deliveryItems).values(
          calc.items.map((i) => ({
            deliveryId: delivery!.id,
            material: i.material,
            units: i.units,
            weightKg: i.weightKg.toFixed(2),
          })),
        );

        const afterBase = locked.pointsBalance + calc.basePoints;
        const newBalance = locked.pointsBalance + calc.pointsEarned;
        const ref = { referenceType: 'delivery', referenceId: delivery!.id, userId: user.id };
        await tx.insert(pointTransactions).values({
          ...ref, type: 'EARN_DELIVERY', amount: calc.basePoints, balanceAfter: afterBase,
        });
        if (calc.rainBonusPoints > 0) {
          await tx.insert(pointTransactions).values({
            ...ref, type: 'EARN_RAIN_BONUS', amount: calc.rainBonusPoints, balanceAfter: newBalance,
          });
        }

        await tx
          .update(users)
          .set({
            pointsBalance: newBalance,
            totalKgRecovered: round2(Number(locked.totalKgRecovered) + calc.totalWeightKg).toFixed(2),
            totalContainersDiverted: locked.totalContainersDiverted + calc.containersDiverted,
            updatedAt: new Date(),
          })
          .where(eq(users.id, user.id));

        this.logger.log(
          `Delivery created id=${delivery!.id} user=${user.id} station=${station.code} points=${calc.pointsEarned}${calc.rainBonusApplied ? ' rain_bonus=yes' : ''}`,
        );
        return {
          deliveryId: delivery!.id,
          station: { id: station.id, code: station.code, name: station.name },
          totalWeightKg: calc.totalWeightKg,
          containersDiverted: calc.containersDiverted,
          basePoints: calc.basePoints,
          rainBonusApplied: calc.rainBonusApplied,
          rainBonusPoints: calc.rainBonusPoints,
          pointsEarned: calc.pointsEarned,
          newPointsBalance: newBalance,
          items: calc.items,
          createdAt: delivery!.createdAt,
        };
      });
    } catch (error) {
      if (isUniqueViolation(error)) {
        this.logger.warn(`Reused qr_session_token user=${user.id} station=${station.code}`);
        throw new ConflictException('qr_session_token already used');
      }
      throw error;
    }
  }

  async list(user: UserRow, query: ListDeliveriesQuery) {
    const { total, rows } = await this.repo.listForUser(user.id, {
      page: query.page,
      perPage: query.per_page,
      material: query.material,
    });
    return {
      items: rows,
      pagination: {
        page: query.page,
        perPage: query.per_page,
        total,
        totalPages: Math.max(1, Math.ceil(total / query.per_page)),
      },
    };
  }
}
