import { Injectable, NotFoundException } from '@nestjs/common';
import type { UserRow } from '../../auth/repositories/users.repository.js';
import { RewardsRepository, type RewardRow } from '../repositories/rewards.repository.js';
import type { ListRewardsQuery } from '../schemas/rewards.schemas.js';

const num = (v: string | null) => (v === null ? null : Number(v));

function toDto(r: RewardRow, user: UserRow, activeCount: number) {
  return {
    id: r.id,
    brand: r.brand,
    title: r.title,
    subtitle: r.subtitle,
    category: r.category,
    pointsCost: r.pointsCost,
    originalPrice: num(r.originalPrice),
    promoPrice: num(r.promoPrice),
    redemptionType: r.redemptionType,
    imageUrl: r.imageUrl,
    logoUrl: r.logoUrl,
    terms: r.terms,
    userActiveCount: activeCount,
    canAfford: user.pointsBalance >= r.pointsCost,
  };
}

@Injectable()
export class RewardsService {
  constructor(private readonly repo: RewardsRepository) {}

  async list(user: UserRow, query: ListRewardsQuery) {
    const rows = await this.repo.listActive(query.category === 'all' ? undefined : query.category);
    const counts = await this.repo.activeCounts(user.id, rows.map((r) => r.id));
    return rows.map((r) => toDto(r, user, counts.get(r.id) ?? 0));
  }

  async get(user: UserRow, id: number) {
    const reward = await this.repo.findActive(id);
    if (!reward) throw new NotFoundException('Reward not found');
    const active = await this.repo.activeRedemptions(user.id, id);
    return { ...toDto(reward, user, active.length), locations: reward.locations, activeRedemptions: active };
  }
}
