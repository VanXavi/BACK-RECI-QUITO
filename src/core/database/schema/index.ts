import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  jsonb,
  numeric,
  pgEnum,
  pgTable,
  serial,
  smallint,
  text,
  timestamp,
  uuid,
  varchar,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';

export const stationZoneEnum = pgEnum('station_zone', ['NORTE', 'CENTRO', 'SUR', 'VALLES']);
export const stationStatusEnum = pgEnum('station_status', ['ONLINE', 'MAINTENANCE', 'FULL']);
export const deliveryMaterialEnum = pgEnum('delivery_material', ['PET', 'ALUMINUM', 'CARDBOARD']);
export const rewardCategoryEnum = pgEnum('reward_category', ['transporte', 'comida', 'cine']);
export const redemptionTypeEnum = pgEnum('redemption_type', ['QR_TICKET', 'COUPON_CODE']);
export const redemptionStatusEnum = pgEnum('redemption_status', ['ACTIVE', 'USED', 'EXPIRED']);
export const pointTransactionTypeEnum = pgEnum('point_transaction_type', [
  'EARN_DELIVERY',
  'EARN_RAIN_BONUS',
  'SPEND_REDEMPTION',
]);

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 120 }).notNull(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  password: varchar('password', { length: 255 }).notNull(),
  sector: varchar('sector', { length: 120 }),
  pointsBalance: integer('points_balance').notNull().default(0),
  totalKgRecovered: numeric('total_kg_recovered', { precision: 8, scale: 2 }).notNull().default('0.00'),
  totalContainersDiverted: integer('total_containers_diverted').notNull().default(0),
  avatarUrl: text('avatar_url'),
  /** `true` para administradores; `null` (nunca `false`) para el resto. Se gestiona solo desde `ADMIN_EMAILS`. */
  isAdmin: boolean('is_admin'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

export const recyclingStations = pgTable(
  'recycling_stations',
  {
    id: serial('id').primaryKey(),
    code: varchar('code', { length: 50 }).notNull().unique(),
    name: varchar('name', { length: 160 }).notNull(),
    zone: stationZoneEnum('zone').notNull(),
    address: text('address').notNull(),
    latitude: numeric('latitude', { precision: 10, scale: 7 }).notNull(),
    longitude: numeric('longitude', { precision: 10, scale: 7 }).notNull(),
    status: stationStatusEnum('status').notNull().default('ONLINE'),
    fillPercentage: smallint('fill_percentage').notNull().default(0),
    acceptedMaterials: jsonb('accepted_materials').$type<string[]>().notNull().default([]),
    schedule: varchar('schedule', { length: 120 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('recycling_stations_zone_idx').on(table.zone),
    index('recycling_stations_status_idx').on(table.status),
    index('recycling_stations_lat_lng_idx').on(table.latitude, table.longitude),
  ],
);

export const deliveries = pgTable(
  'deliveries',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    stationId: integer('station_id')
      .notNull()
      .references(() => recyclingStations.id, { onDelete: 'restrict' }),
    qrSessionToken: varchar('qr_session_token', { length: 255 }).notNull(),
    totalWeightKg: numeric('total_weight_kg', { precision: 8, scale: 2 }).notNull(),
    containersDiverted: integer('containers_diverted').notNull(),
    pointsEarned: integer('points_earned').notNull(),
    rainBonusApplied: boolean('rain_bonus_applied').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('deliveries_qr_session_token_uq').on(table.qrSessionToken),
    index('deliveries_user_id_idx').on(table.userId),
    index('deliveries_station_id_idx').on(table.stationId),
    index('deliveries_created_at_idx').on(table.createdAt),
  ],
);

export const deliveryItems = pgTable(
  'delivery_items',
  {
    id: serial('id').primaryKey(),
    deliveryId: integer('delivery_id')
      .notNull()
      .references(() => deliveries.id, { onDelete: 'cascade' }),
    material: deliveryMaterialEnum('material').notNull(),
    units: integer('units').notNull(),
    weightKg: numeric('weight_kg', { precision: 8, scale: 2 }).notNull(),
  },
  (table) => [index('delivery_items_delivery_id_idx').on(table.deliveryId)],
);

export const rewards = pgTable('rewards', {
  id: serial('id').primaryKey(),
  brand: varchar('brand', { length: 120 }).notNull(),
  title: varchar('title', { length: 180 }).notNull(),
  subtitle: text('subtitle'),
  category: rewardCategoryEnum('category').notNull(),
  pointsCost: integer('points_cost').notNull(),
  originalPrice: numeric('original_price', { precision: 8, scale: 2 }),
  promoPrice: numeric('promo_price', { precision: 8, scale: 2 }),
  redemptionType: redemptionTypeEnum('redemption_type').notNull(),
  imageUrl: text('image_url'),
  logoUrl: text('logo_url'),
  terms: text('terms'),
  locations: jsonb('locations').$type<string[]>().notNull().default([]),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const redemptions = pgTable(
  'redemptions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    rewardId: integer('reward_id')
      .notNull()
      .references(() => rewards.id, { onDelete: 'restrict' }),
    uniqueUuid: uuid('unique_uuid').notNull().unique(),
    couponCode: varchar('coupon_code', { length: 10 }).unique(),
    qrPayload: text('qr_payload'),
    qrSignature: varchar('qr_signature', { length: 64 }).notNull(),
    status: redemptionStatusEnum('status').notNull().default('ACTIVE'),
    pointsSpent: integer('points_spent').notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('redemptions_user_id_idx').on(table.userId),
    index('redemptions_reward_id_idx').on(table.rewardId),
    index('redemptions_user_status_idx').on(table.userId, table.status),
  ],
);

export const pointTransactions = pgTable(
  'point_transactions',
  {
    id: serial('id').primaryKey(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'restrict' }),
    type: pointTransactionTypeEnum('type').notNull(),
    amount: integer('amount').notNull(),
    balanceAfter: integer('balance_after').notNull(),
    referenceType: varchar('reference_type', { length: 40 }),
    referenceId: integer('reference_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('point_transactions_user_id_idx').on(table.userId),
    index('point_transactions_created_at_idx').on(table.createdAt),
    index('point_transactions_reference_idx').on(table.referenceType, table.referenceId),
  ],
);

export const refreshTokens = pgTable(
  'refresh_tokens',
  {
    id: varchar('id', { length: 128 }).primaryKey(),
    familyId: varchar('family_id', { length: 128 }).notNull(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    claims: jsonb('claims').$type<Record<string, unknown>>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    familyExpiresAt: timestamp('family_expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
  },
  (table) => [
    index('refresh_tokens_user_id_idx').on(table.userId),
    index('refresh_tokens_family_id_idx').on(table.familyId),
  ],
);

export const revokedRefreshFamilies = pgTable('revoked_refresh_families', {
  familyId: varchar('family_id', { length: 128 }).primaryKey(),
  revokedAt: timestamp('revoked_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Claves de idempotencia de `POST /redemptions` (cabecera `Idempotency-Key`). Viven en Postgres, no en memoria,
 * para que un reintento tras un reinicio siga devolviendo la misma respuesta sin descontar PUNTOS dos veces.
 */
export const idempotencyKeys = pgTable(
  'idempotency_keys',
  {
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    key: varchar('key', { length: 64 }).notNull(),
    requestHash: varchar('request_hash', { length: 64 }).notNull(),
    statusCode: smallint('status_code').notNull(),
    response: jsonb('response').$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('idempotency_keys_user_key_uq').on(table.userId, table.key),
    index('idempotency_keys_created_at_idx').on(table.createdAt),
  ],
);

/** Tarifa por material, editable desde el panel. Los valores iniciales los siembra la migración. */
export const materialRates = pgTable('material_rates', {
  material: deliveryMaterialEnum('material').primaryKey(),
  pointsPerKg: numeric('points_per_kg', { precision: 8, scale: 2 }).notNull(),
  unitWeightKg: numeric('unit_weight_kg', { precision: 6, scale: 4 }).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Ajustes sueltos (clave → JSON): `rain_bonus_multiplier`, `redemption_ttl_days`. Sin fila se usan los valores por defecto. */
export const appSettings = pgTable('app_settings', {
  key: varchar('key', { length: 60 }).primaryKey(),
  value: jsonb('value').$type<unknown>().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Reglas sector → zona: la primera habilitada (por `position`) cuya palabra clave aparezca al inicio de una palabra del sector.
 * Texto plano normalizado (minúsculas, sin acentos), nunca regex.
 */
export const sectorRules = pgTable(
  'sector_rules',
  {
    id: serial('id').primaryKey(),
    zone: stationZoneEnum('zone').notNull(),
    keyword: varchar('keyword', { length: 80 }).notNull(),
    position: integer('position').notNull(),
    enabled: boolean('enabled').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('sector_rules_position_idx').on(table.position)],
);

/** Registro de cambios hechos desde el panel (quién, qué y valores antes/después). Solo inserts. */
export const adminAuditLog = pgTable(
  'admin_audit_log',
  {
    id: serial('id').primaryKey(),
    adminId: integer('admin_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    action: varchar('action', { length: 40 }).notNull(),
    entity: varchar('entity', { length: 40 }).notNull(),
    entityId: varchar('entity_id', { length: 60 }),
    before: jsonb('before').$type<unknown>(),
    after: jsonb('after').$type<unknown>(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('admin_audit_log_created_at_idx').on(table.createdAt)],
);

export const usersRelations = relations(users, ({ many }) => ({
  deliveries: many(deliveries),
  redemptions: many(redemptions),
  pointTransactions: many(pointTransactions),
}));

export const recyclingStationsRelations = relations(recyclingStations, ({ many }) => ({
  deliveries: many(deliveries),
}));

export const deliveriesRelations = relations(deliveries, ({ one, many }) => ({
  user: one(users, { fields: [deliveries.userId], references: [users.id] }),
  station: one(recyclingStations, {
    fields: [deliveries.stationId],
    references: [recyclingStations.id],
  }),
  items: many(deliveryItems),
}));

export const deliveryItemsRelations = relations(deliveryItems, ({ one }) => ({
  delivery: one(deliveries, {
    fields: [deliveryItems.deliveryId],
    references: [deliveries.id],
  }),
}));

export const rewardsRelations = relations(rewards, ({ many }) => ({
  redemptions: many(redemptions),
}));

export const redemptionsRelations = relations(redemptions, ({ one }) => ({
  user: one(users, { fields: [redemptions.userId], references: [users.id] }),
  reward: one(rewards, { fields: [redemptions.rewardId], references: [rewards.id] }),
}));

export const pointTransactionsRelations = relations(pointTransactions, ({ one }) => ({
  user: one(users, { fields: [pointTransactions.userId], references: [users.id] }),
}));
