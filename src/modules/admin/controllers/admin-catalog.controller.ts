import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import type { UserRow } from '../../auth/repositories/users.repository.js';
import { AdminDocs } from '../admin.docs.js';
import { AdminGuard } from '../guards/admin.guard.js';
import {
  createRewardSchema, createStationSchema, updateRewardSchema, updateStationSchema,
  type CreateRewardInput, type CreateStationInput, type UpdateRewardInput, type UpdateStationInput,
} from '../schemas/admin.schemas.js';
import { AdminCatalogService } from '../services/admin-catalog.service.js';

const idParam = z.coerce.number().int().positive();

/** Estaciones y recompensas. */
@ApiTags('Administración')
@UseGuards(AdminGuard)
@Throttle({ default: { limit: 300, ttl: 60_000 } })
@Controller('admin')
export class AdminCatalogController {
  constructor(private readonly catalog: AdminCatalogService) {}

  @Get('stations')
  @AdminDocs.listStations()
  listStations() {
    return this.catalog.listStations();
  }

  @Post('stations')
  @AdminDocs.createStation()
  createStation(@CurrentUser() admin: UserRow, @Body({ schema: createStationSchema }) body: CreateStationInput) {
    return this.catalog.createStation(admin.id, body);
  }

  @Patch('stations/:id')
  @AdminDocs.updateStation()
  updateStation(
    @CurrentUser() admin: UserRow,
    @Param('id', { schema: idParam }) id: number,
    @Body({ schema: updateStationSchema }) body: UpdateStationInput,
  ) {
    return this.catalog.updateStation(admin.id, id, body);
  }

  @Get('rewards')
  @AdminDocs.listRewards()
  listRewards() {
    return this.catalog.listRewards();
  }

  @Post('rewards')
  @AdminDocs.createReward()
  createReward(@CurrentUser() admin: UserRow, @Body({ schema: createRewardSchema }) body: CreateRewardInput) {
    return this.catalog.createReward(admin.id, body);
  }

  @Patch('rewards/:id')
  @AdminDocs.updateReward()
  updateReward(
    @CurrentUser() admin: UserRow,
    @Param('id', { schema: idParam }) id: number,
    @Body({ schema: updateRewardSchema }) body: UpdateRewardInput,
  ) {
    return this.catalog.updateReward(admin.id, id, body);
  }
}
