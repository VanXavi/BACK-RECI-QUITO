import { Controller, Get, Param, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import type { UserRow } from '../../auth/repositories/users.repository.js';
import { RewardsDocs } from '../rewards.docs.js';
import { listRewardsQuerySchema, rewardIdParamSchema, type ListRewardsQuery } from '../schemas/rewards.schemas.js';
import { RewardsService } from '../services/rewards.service.js';

@ApiTags('Recompensas')
@Controller('rewards')
export class RewardsController {
  constructor(private readonly rewards: RewardsService) {}

  @Get()
  @RewardsDocs.list()
  list(@CurrentUser() user: UserRow, @Query({ schema: listRewardsQuerySchema }) query: ListRewardsQuery) {
    return this.rewards.list(user, query);
  }

  @Get(':id')
  @RewardsDocs.get()
  get(@CurrentUser() user: UserRow, @Param('id', { schema: rewardIdParamSchema }) id: number) {
    return this.rewards.get(user, id);
  }
}
