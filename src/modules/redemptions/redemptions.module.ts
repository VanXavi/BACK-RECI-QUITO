import { Module } from '@nestjs/common';
import { SettingsModule } from '../settings/settings.module.js';
import { RedemptionsController } from './controllers/redemptions.controller.js';
import { ValidatorKeyProvider } from './providers/validator-key.provider.js';
import { RedemptionsRepository } from './repositories/redemptions.repository.js';
import { RedemptionsService } from './services/redemptions.service.js';

@Module({
  imports: [SettingsModule],
  controllers: [RedemptionsController],
  providers: [RedemptionsService, RedemptionsRepository, ValidatorKeyProvider],
})
export class RedemptionsModule {}
