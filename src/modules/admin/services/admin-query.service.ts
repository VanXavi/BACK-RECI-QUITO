import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, count, desc, eq, ilike, or, sql, sum } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../../../core/database/schema/index.js';
import {
  adminAuditLog, deliveries, pointTransactions, recyclingStations, redemptions, rewards, users,
} from '../../../core/database/schema/index.js';
import type { ListAuditQuery, ListRedemptionsQuery, ListUsersQuery } from '../schemas/admin.schemas.js';

type Db = NodePgDatabase<typeof schema>;

const pagination = (page: number, perPage: number, total: number) => ({
  page, perPage, total, totalPages: Math.max(1, Math.ceil(total / perPage)),
});

/** Escapa `%`, `_` y `\` para que el texto buscado se trate literalmente en un `ILIKE`. */
const escapeLike = (text: string) => text.replace(/[\\%_]/g, (c) => `\\${c}`);

/** Consultas de solo lectura del panel. Nunca devuelve `password` ni tokens. */
@Injectable()
export class AdminQueryService {
  constructor(@InjectDrizzle() private readonly db: Db) {}

  async metrics() {
    const [[u], [d], [earned], [spent], byStatus] = await Promise.all([
      this.db.select({ total: count(), admins: sql<number>`count(*) filter (where ${users.isAdmin} is true)::int` }).from(users),
      this.db.select({
        total: count(),
        kg: sum(deliveries.totalWeightKg),
        containers: sum(deliveries.containersDiverted),
        rainBonus: sql<number>`count(*) filter (where ${deliveries.rainBonusApplied})::int`,
      }).from(deliveries),
      this.db.select({ total: sum(pointTransactions.amount) }).from(pointTransactions).where(sql`${pointTransactions.amount} > 0`),
      this.db.select({ total: sum(redemptions.pointsSpent) }).from(redemptions),
      this.db.select({ status: redemptions.status, total: count() }).from(redemptions).groupBy(redemptions.status),
    ]);
    const redemptionsByStatus = { active: 0, used: 0, expired: 0 };
    for (const r of byStatus) redemptionsByStatus[r.status.toLowerCase() as keyof typeof redemptionsByStatus] = r.total;
    const [stationCounts] = await this.db.select({
      total: count(),
      online: sql<number>`count(*) filter (where ${recyclingStations.status} = 'ONLINE')::int`,
    }).from(recyclingStations);
    return {
      users: u!.total,
      admins: u!.admins,
      deliveries: d!.total,
      totalKgRecovered: Number(d!.kg ?? 0),
      containersDiverted: Number(d!.containers ?? 0),
      deliveriesWithRainBonus: d!.rainBonus,
      pointsIssued: Number(earned!.total ?? 0),
      pointsSpent: Number(spent!.total ?? 0),
      redemptionsByStatus,
      stations: { total: stationCounts!.total, online: stationCounts!.online },
    };
  }

  async listUsers(query: ListUsersQuery) {
    const term = query.q ? `%${escapeLike(query.q)}%` : undefined;
    const where = term ? or(ilike(users.name, term), ilike(users.email, term), ilike(users.sector, term)) : undefined;
    const [total, rows] = await Promise.all([
      this.db.select({ total: count() }).from(users).where(where).then((r) => r[0]!.total),
      this.db.select({
        id: users.id, name: users.name, email: users.email, sector: users.sector, pointsBalance: users.pointsBalance,
        totalKgRecovered: users.totalKgRecovered, totalContainersDiverted: users.totalContainersDiverted,
        isAdmin: users.isAdmin, createdAt: users.createdAt,
      }).from(users).where(where).orderBy(desc(users.createdAt), desc(users.id))
        .limit(query.per_page).offset((query.page - 1) * query.per_page),
    ]);
    return {
      items: rows.map((r) => ({ ...r, totalKgRecovered: Number(r.totalKgRecovered), isAdmin: r.isAdmin === true })),
      pagination: pagination(query.page, query.per_page, total),
    };
  }

  async getUser(id: number) {
    const [user] = await this.db.select({
      id: users.id, name: users.name, email: users.email, sector: users.sector, pointsBalance: users.pointsBalance,
      totalKgRecovered: users.totalKgRecovered, totalContainersDiverted: users.totalContainersDiverted,
      isAdmin: users.isAdmin, createdAt: users.createdAt,
    }).from(users).where(eq(users.id, id));
    if (!user) throw new NotFoundException('User not found');

    const [recentDeliveries, recentRedemptions, recentTransactions] = await Promise.all([
      this.db.select({
        id: deliveries.id, station: recyclingStations.name, totalWeightKg: deliveries.totalWeightKg,
        containersDiverted: deliveries.containersDiverted, pointsEarned: deliveries.pointsEarned,
        rainBonusApplied: deliveries.rainBonusApplied, createdAt: deliveries.createdAt,
      }).from(deliveries).innerJoin(recyclingStations, eq(recyclingStations.id, deliveries.stationId))
        .where(eq(deliveries.userId, id)).orderBy(desc(deliveries.createdAt), desc(deliveries.id)).limit(10),
      this.db.select({
        id: redemptions.id, title: rewards.title, brand: rewards.brand, status: redemptions.status,
        pointsSpent: redemptions.pointsSpent, expiresAt: redemptions.expiresAt, usedAt: redemptions.usedAt, createdAt: redemptions.createdAt,
      }).from(redemptions).innerJoin(rewards, eq(rewards.id, redemptions.rewardId))
        .where(eq(redemptions.userId, id)).orderBy(desc(redemptions.createdAt), desc(redemptions.id)).limit(10),
      this.db.select().from(pointTransactions).where(eq(pointTransactions.userId, id))
        .orderBy(desc(pointTransactions.createdAt), desc(pointTransactions.id)).limit(20),
    ]);
    return {
      ...user,
      totalKgRecovered: Number(user.totalKgRecovered),
      isAdmin: user.isAdmin === true,
      recentDeliveries: recentDeliveries.map((d) => ({ ...d, totalWeightKg: Number(d.totalWeightKg) })),
      recentRedemptions,
      recentTransactions: recentTransactions.map((t) => ({
        id: t.id, type: t.type, amount: t.amount, balanceAfter: t.balanceAfter, createdAt: t.createdAt,
      })),
    };
  }

  async listRedemptions(query: ListRedemptionsQuery) {
    const where = query.status ? and(eq(redemptions.status, query.status)) : undefined;
    const [total, rows] = await Promise.all([
      this.db.select({ total: count() }).from(redemptions).where(where).then((r) => r[0]!.total),
      this.db.select({
        id: redemptions.id, status: redemptions.status, pointsSpent: redemptions.pointsSpent, couponCode: redemptions.couponCode,
        expiresAt: redemptions.expiresAt, usedAt: redemptions.usedAt, createdAt: redemptions.createdAt,
        userId: users.id, userName: users.name, rewardTitle: rewards.title, rewardBrand: rewards.brand,
      }).from(redemptions)
        .innerJoin(users, eq(users.id, redemptions.userId))
        .innerJoin(rewards, eq(rewards.id, redemptions.rewardId))
        .where(where).orderBy(desc(redemptions.createdAt), desc(redemptions.id))
        .limit(query.per_page).offset((query.page - 1) * query.per_page),
    ]);
    return { items: rows, pagination: pagination(query.page, query.per_page, total) };
  }

  async listAudit(query: ListAuditQuery) {
    const [total, rows] = await Promise.all([
      this.db.select({ total: count() }).from(adminAuditLog).then((r) => r[0]!.total),
      this.db.select({
        id: adminAuditLog.id, action: adminAuditLog.action, entity: adminAuditLog.entity, entityId: adminAuditLog.entityId,
        before: adminAuditLog.before, after: adminAuditLog.after, createdAt: adminAuditLog.createdAt,
        adminId: users.id, adminName: users.name,
      }).from(adminAuditLog).innerJoin(users, eq(users.id, adminAuditLog.adminId))
        .orderBy(desc(adminAuditLog.createdAt), desc(adminAuditLog.id))
        .limit(query.per_page).offset((query.page - 1) * query.per_page),
    ]);
    return { items: rows, pagination: pagination(query.page, query.per_page, total) };
  }
}
