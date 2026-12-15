import {
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PasswordHasher, TokenService } from '@nestjs/authentication';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, gt, isNull, or } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../../../core/database/schema/index.js';
import { redemptions, rewards } from '../../../core/database/schema/index.js';
import type { UpdateProfileInput } from '../schemas/user.schemas.js';
import { UsersRepository, type UserRow } from '../../auth/repositories/users.repository.js';
import { computeLevel } from '../utils/level.js';

type Db = NodePgDatabase<typeof schema>;

@Injectable()
export class UserService {
  constructor(
    @InjectDrizzle() private readonly db: Db,
    private readonly users: UsersRepository,
    private readonly hasher: PasswordHasher,
    private readonly tokens: TokenService,
  ) {}

  async getProfile(user: UserRow) {
    const activeCoupons = await this.db
      .select({
        id: redemptions.id,
        rewardId: redemptions.rewardId,
        brand: rewards.brand,
        title: rewards.title,
        redemptionType: rewards.redemptionType,
        couponCode: redemptions.couponCode,
        qrPayload: redemptions.qrPayload,
        expiresAt: redemptions.expiresAt,
        createdAt: redemptions.createdAt,
      })
      .from(redemptions)
      .innerJoin(rewards, eq(rewards.id, redemptions.rewardId))
      .where(and(eq(redemptions.userId, user.id), eq(redemptions.status, 'ACTIVE'), or(isNull(redemptions.expiresAt), gt(redemptions.expiresAt, new Date()))))
      .orderBy(desc(redemptions.createdAt));

    const totalKg = Number(user.totalKgRecovered);
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      sector: user.sector,
      avatarUrl: user.avatarUrl,
      isAdmin: user.isAdmin === true,
      pointsBalance: user.pointsBalance,
      totalKgRecovered: totalKg,
      totalContainersDiverted: user.totalContainersDiverted,
      level: computeLevel(totalKg),
      activeCouponsCount: activeCoupons.length,
      activeCoupons,
      createdAt: user.createdAt,
    };
  }

  async updateProfile(user: UserRow, input: UpdateProfileInput) {
    const patch: Partial<Pick<UserRow, 'name' | 'sector' | 'password'>> = {};
    if (input.name !== undefined) patch.name = input.name;
    if (input.sector !== undefined) patch.sector = input.sector;

    let passwordChanged = false;
    if (input.new_password) {
      if (!(await this.hasher.verify(input.current_password!, user.password))) {
        throw new ForbiddenException('Current password is incorrect');
      }
      patch.password = await this.hasher.hash(input.new_password);
      passwordChanged = true;
    }

    const updated = await this.users.update(user.id, patch);
    if (!updated) throw new NotFoundException('User not found');
    // A new password signs the user out of every device.
    if (passwordChanged) await this.tokens.revokeAll(String(user.id));
    return this.getProfile(updated);
  }
}

