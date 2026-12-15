import { Module } from '@nestjs/common';
import { RedemptionsController } from './controllers/redemptions.controller.js';
import { ValidatorKeyProvider } from './providers/validator-key.provider.js';
import { RedemptionsRepository } from './repositories/redemptions.repository.js';
import { RedemptionsService } from './services/redemptions.service.js';

@Module({
  controllers: [RedemptionsController],
  providers: [RedemptionsService, RedemptionsRepository, ValidatorKeyProvider],
})
export class RedemptionsModule {}
