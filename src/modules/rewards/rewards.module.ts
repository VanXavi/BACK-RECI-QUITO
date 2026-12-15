import { Module } from '@nestjs/common';
import { RewardsController } from './controllers/rewards.controller.js';
import { RewardsRepository } from './repositories/rewards.repository.js';
import { RewardsService } from './services/rewards.service.js';

@Module({
  controllers: [RewardsController],
  providers: [RewardsService, RewardsRepository],
  exports: [RewardsRepository],
})
export class RewardsModule {}
