import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, UseGuards } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import type { UserRow } from '../../auth/repositories/users.repository.js';
import {
  createSectorRuleSchema, previewSectorSchema, updatePointsSettingsSchema, updateSectorRuleSchema,
  type CreateSectorRuleInput, type PreviewSectorInput, type UpdatePointsSettingsInput, type UpdateSectorRuleInput,
} from '../../settings/schemas/settings.schemas.js';
import { pointsSettingsDto, SettingsService } from '../../settings/services/settings.service.js';
import { AdminDocs } from '../admin.docs.js';
import { AdminGuard } from '../guards/admin.guard.js';

const idParam = z.coerce.number().int().positive();

/** Parámetros de PUNTOS y reglas sector→zona. */
@ApiTags('Administración')
@UseGuards(AdminGuard)
@Throttle({ default: { limit: 300, ttl: 60_000 } })
@Controller('admin')
export class AdminConfigController {
  constructor(private readonly settings: SettingsService) {}

  @Get('settings/points')
  @AdminDocs.getPoints()
  async getPoints() {
    return pointsSettingsDto(await this.settings.getPointsSettings());
  }

  @Put('settings/points')
  @AdminDocs.putPoints()
  async putPoints(@CurrentUser() admin: UserRow, @Body({ schema: updatePointsSettingsSchema }) body: UpdatePointsSettingsInput) {
    return pointsSettingsDto(await this.settings.updatePointsSettings(admin.id, body));
  }

  @Get('sector-rules')
  @AdminDocs.listRules()
  listRules() {
    return this.settings.getSectorRules();
  }

  // Declarada antes de ':id' para que "preview" no se interprete como un id.
  @Post('sector-rules/preview')
  @HttpCode(200)
  @AdminDocs.previewRule()
  async preview(@Body({ schema: previewSectorSchema }) body: PreviewSectorInput) {
    const { zone, rule } = await this.settings.resolveZone(body.sector);
    return { sector: body.sector, zone, rule };
  }

  @Post('sector-rules')
  @AdminDocs.createRule()
  createRule(@CurrentUser() admin: UserRow, @Body({ schema: createSectorRuleSchema }) body: CreateSectorRuleInput) {
    return this.settings.createSectorRule(admin.id, body);
  }

  @Patch('sector-rules/:id')
  @AdminDocs.updateRule()
  updateRule(
    @CurrentUser() admin: UserRow,
    @Param('id', { schema: idParam }) id: number,
    @Body({ schema: updateSectorRuleSchema }) body: UpdateSectorRuleInput,
  ) {
    return this.settings.updateSectorRule(admin.id, id, body);
  }

  @Delete('sector-rules/:id')
  @HttpCode(204)
  @AdminDocs.deleteRule()
  async deleteRule(@CurrentUser() admin: UserRow, @Param('id', { schema: idParam }) id: number): Promise<void> {
    await this.settings.deleteSectorRule(admin.id, id);
  }
}
