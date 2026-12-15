import { Module } from '@nestjs/common';
import { SettingsService } from './services/settings.service.js';

@Module({
  providers: [SettingsService],
  exports: [SettingsService],
})
export class SettingsModule {}
