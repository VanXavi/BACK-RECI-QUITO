import { Injectable } from '@nestjs/common';
import type { UserRow } from '../../auth/repositories/users.repository.js';
import { DeliveriesRepository } from '../../recycling/repositories/deliveries.repository.js';
import { RewardsRepository, type RewardRow } from '../../rewards/repositories/rewards.repository.js';
import { computeLevel } from '../../user/utils/level.js';
import { WeatherService } from '../../weather/services/weather.service.js';

const QUICK_REWARDS = 4;
const RECENT_DELIVERIES = 5;

const rewardCard = (r: RewardRow) => ({
  id: r.id, brand: r.brand, title: r.title, category: r.category, pointsCost: r.pointsCost,
  redemptionType: r.redemptionType, imageUrl: r.imageUrl, logoUrl: r.logoUrl,
});

/** Meta dinámica: la recompensa más cercana que el saldo aún no alcanza. */
export function nextGoal(balance: number, active: RewardRow[]) {
  const target = active.filter((r) => r.pointsCost > balance).sort((a, b) => a.pointsCost - b.pointsCost || a.id - b.id)[0];
  if (!target) return null;
  return {
    reward: rewardCard(target),
    pointsNeeded: target.pointsCost - balance,
    progressPct: Math.min(100, Math.floor((balance / target.pointsCost) * 100)),
  };
}

@Injectable()
export class DashboardService {
  constructor(
    private readonly rewards: RewardsRepository,
    private readonly deliveries: DeliveriesRepository,
    private readonly weather: WeatherService,
  ) {}

  /** Todo lo que pinta la pantalla Inicio en una sola llamada. */
  async summary(user: UserRow) {
    const [active, recent] = await Promise.all([
      this.rewards.listActive(),
      this.deliveries.listForUser(user.id, { page: 1, perPage: RECENT_DELIVERIES }),
    ]);
    const totalKg = Number(user.totalKgRecovered);
    const affordable = active.filter((r) => r.pointsCost <= user.pointsBalance);

    return {
      user: { id: user.id, name: user.name, sector: user.sector },
      pointsBalance: user.pointsBalance,
      totalKgRecovered: totalKg,
      totalContainersDiverted: user.totalContainersDiverted,
      level: computeLevel(totalKg),
      nextGoal: nextGoal(user.pointsBalance, active),
      quickRewards: affordable.slice(0, QUICK_REWARDS).map((r) => ({ ...rewardCard(r), canAfford: true })),
      recentDeliveries: recent.rows.map((d) => ({
        id: d.id, stationId: d.stationId, stationName: d.stationName, totalWeightKg: d.totalWeightKg,
        containersDiverted: d.containersDiverted, pointsEarned: d.pointsEarned, rainBonusApplied: d.rainBonusApplied,
        createdAt: d.createdAt, items: d.items,
      })),
    };
  }

  async pluvialStatus(user: UserRow) {
    return this.weather.getPluvialStatus(user.sector);
  }
}
