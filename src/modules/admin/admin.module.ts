import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { RecyclingModule } from '../recycling/recycling.module.js';
import { RewardsModule } from '../rewards/rewards.module.js';
import { SettingsModule } from '../settings/settings.module.js';
import { AdminCatalogController } from './controllers/admin-catalog.controller.js';
import { AdminConfigController } from './controllers/admin-config.controller.js';
import { AdminReportsController } from './controllers/admin-reports.controller.js';
import { AdminController } from './controllers/admin.controller.js';
import { AdminGuard } from './guards/admin.guard.js';
import { AdminCatalogService } from './services/admin-catalog.service.js';
import { AdminProvisioningService } from './services/admin-provisioning.service.js';
import { AdminQueryService } from './services/admin-query.service.js';

@Module({
  imports: [AuthModule, SettingsModule, RecyclingModule, RewardsModule],
  controllers: [AdminController, AdminConfigController, AdminCatalogController, AdminReportsController],
  providers: [AdminGuard, AdminProvisioningService, AdminCatalogService, AdminQueryService],
  exports: [AdminGuard],
})
export class AdminModule {}
