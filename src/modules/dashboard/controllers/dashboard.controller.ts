import { Controller, Get } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import type { UserRow } from '../../auth/repositories/users.repository.js';
import { DashboardDocs } from '../dashboard.docs.js';
import { DashboardService } from '../services/dashboard.service.js';

@ApiTags('Inicio')
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('summary')
  @DashboardDocs.summary()
  summary(@CurrentUser() user: UserRow) {
    return this.dashboard.summary(user);
  }

  @Get('pluvial-status')
  @DashboardDocs.pluvialStatus()
  pluvialStatus(@CurrentUser() user: UserRow) {
    return this.dashboard.pluvialStatus(user);
  }
}
