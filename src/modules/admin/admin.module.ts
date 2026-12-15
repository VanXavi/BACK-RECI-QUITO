import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { AdminController } from './controllers/admin.controller.js';
import { AdminGuard } from './guards/admin.guard.js';
import { AdminProvisioningService } from './services/admin-provisioning.service.js';

@Module({
  imports: [AuthModule],
  controllers: [AdminController],
  providers: [AdminGuard, AdminProvisioningService],
  exports: [AdminGuard],
})
export class AdminModule {}
