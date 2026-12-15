import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { ApiTags } from '@nestjs/swagger';
import type { UserRow } from '../../auth/repositories/users.repository.js';
import { RecyclingDocs } from '../recycling.docs.js';
import {
  createDeliverySchema,
  listDeliveriesQuerySchema,
  type CreateDeliveryInput,
  type ListDeliveriesQuery,
} from '../schemas/recycling.schemas.js';
import { DeliveriesService } from '../services/deliveries.service.js';

@ApiTags('Reciclaje')
@Controller('recycling/deliveries')
export class DeliveriesController {
  constructor(private readonly deliveries: DeliveriesService) {}

  @Post()
  @RecyclingDocs.createDelivery()
  create(@CurrentUser() user: UserRow, @Body({ schema: createDeliverySchema }) body: CreateDeliveryInput) {
    return this.deliveries.create(user, body);
  }

  @Get()
  @RecyclingDocs.listDeliveries()
  list(@CurrentUser() user: UserRow, @Query({ schema: listDeliveriesQuerySchema }) query: ListDeliveriesQuery) {
    return this.deliveries.list(user, query);
  }
}
