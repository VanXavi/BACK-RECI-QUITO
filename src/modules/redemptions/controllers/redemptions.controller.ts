import { Body, Controller, Get, Headers, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { Authenticate, CurrentUser } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import { JwtAuthProvider } from '../../auth/providers/jwt-auth.provider.js';
import type { UserRow } from '../../auth/repositories/users.repository.js';
import { RedemptionsDocs } from '../redemptions.docs.js';
import { ValidatorKeyProvider, type ValidatorPrincipal } from '../providers/validator-key.provider.js';
import {
  parseIdempotencyKey,
  listRedemptionsQuerySchema,
  redeemSchema,
  redemptionIdParamSchema,
  type ListRedemptionsQuery,
  type RedeemInput,
} from '../schemas/redemptions.schemas.js';
import { RedemptionsService } from '../services/redemptions.service.js';

@ApiTags('Canjes')
@Controller('redemptions')
export class RedemptionsController {
  constructor(private readonly redemptions: RedemptionsService) {}

  @Post()
  @RedemptionsDocs.redeem()
  redeem(
    @CurrentUser() user: UserRow,
    @Body({ schema: redeemSchema }) body: RedeemInput,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    return this.redemptions.redeem(user, body.reward_id, parseIdempotencyKey(idempotencyKey));
  }

  @Get()
  @RedemptionsDocs.list()
  list(@CurrentUser() user: UserRow, @Query({ schema: listRedemptionsQuerySchema }) query: ListRedemptionsQuery) {
    return this.redemptions.list(user, query);
  }

  @Get(':id')
  @RedemptionsDocs.get()
  get(@CurrentUser() user: UserRow, @Param('id', { schema: redemptionIdParamSchema }) id: number) {
    return this.redemptions.get(user, id);
  }

  @Patch(':id/mark-used')
  @HttpCode(200)
  @Authenticate({ providers: [JwtAuthProvider, ValidatorKeyProvider] })
  @RedemptionsDocs.markUsed()
  markUsed(
    @CurrentUser() principal: UserRow | ValidatorPrincipal,
    @Param('id', { schema: redemptionIdParamSchema }) id: number,
  ) {
    return this.redemptions.markUsed(principal, id);
  }
}
