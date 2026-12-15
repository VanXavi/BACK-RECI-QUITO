import { Controller, Get, Param, Query, UseGuards } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { z } from 'zod';
import { AdminDocs } from '../admin.docs.js';
import { AdminGuard } from '../guards/admin.guard.js';
import {
  listAuditQuerySchema, listRedemptionsQuerySchema, listUsersQuerySchema,
  type ListAuditQuery, type ListRedemptionsQuery, type ListUsersQuery,
} from '../schemas/admin.schemas.js';
import { AdminQueryService } from '../services/admin-query.service.js';

const idParam = z.coerce.number().int().positive();

/** Consultas de solo lectura: métricas, usuarios, canjes y auditoría. */
@ApiTags('Administración')
@UseGuards(AdminGuard)
@Throttle({ default: { limit: 300, ttl: 60_000 } })
@Controller('admin')
export class AdminReportsController {
  constructor(private readonly queries: AdminQueryService) {}

  @Get('metrics')
  @AdminDocs.metrics()
  metrics() {
    return this.queries.metrics();
  }

  @Get('users')
  @AdminDocs.listUsers()
  users(@Query({ schema: listUsersQuerySchema }) query: ListUsersQuery) {
    return this.queries.listUsers(query);
  }

  @Get('users/:id')
  @AdminDocs.getUser()
  user(@Param('id', { schema: idParam }) id: number) {
    return this.queries.getUser(id);
  }

  @Get('redemptions')
  @AdminDocs.listRedemptions()
  redemptions(@Query({ schema: listRedemptionsQuerySchema }) query: ListRedemptionsQuery) {
    return this.queries.listRedemptions(query);
  }

  @Get('audit-log')
  @AdminDocs.auditLog()
  audit(@Query({ schema: listAuditQuerySchema }) query: ListAuditQuery) {
    return this.queries.listAudit(query);
  }
}
