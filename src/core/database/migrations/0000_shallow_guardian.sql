CREATE TYPE "public"."delivery_material" AS ENUM('PET', 'ALUMINUM', 'CARDBOARD');--> statement-breakpoint
CREATE TYPE "public"."point_transaction_type" AS ENUM('EARN_DELIVERY', 'EARN_RAIN_BONUS', 'SPEND_REDEMPTION');--> statement-breakpoint
CREATE TYPE "public"."redemption_status" AS ENUM('ACTIVE', 'USED', 'EXPIRED');--> statement-breakpoint
CREATE TYPE "public"."redemption_type" AS ENUM('QR_TICKET', 'COUPON_CODE');--> statement-breakpoint
CREATE TYPE "public"."reward_category" AS ENUM('transporte', 'comida', 'cine');--> statement-breakpoint
CREATE TYPE "public"."station_status" AS ENUM('ONLINE', 'MAINTENANCE', 'FULL');--> statement-breakpoint
CREATE TYPE "public"."station_zone" AS ENUM('NORTE', 'CENTRO', 'SUR', 'VALLES');--> statement-breakpoint
CREATE TABLE "deliveries" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"station_id" integer NOT NULL,
	"qr_session_token" varchar(255) NOT NULL,
	"total_weight_kg" numeric(8, 2) NOT NULL,
	"containers_diverted" integer NOT NULL,
	"points_earned" integer NOT NULL,
	"rain_bonus_applied" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "delivery_items" (
	"id" serial PRIMARY KEY NOT NULL,
	"delivery_id" integer NOT NULL,
	"material" "delivery_material" NOT NULL,
	"units" integer NOT NULL,
	"weight_kg" numeric(8, 2) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "point_transactions" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"type" "point_transaction_type" NOT NULL,
	"amount" integer NOT NULL,
	"balance_after" integer NOT NULL,
	"reference_type" varchar(40),
	"reference_id" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "recycling_stations" (
	"id" serial PRIMARY KEY NOT NULL,
	"code" varchar(50) NOT NULL,
	"name" varchar(160) NOT NULL,
	"zone" "station_zone" NOT NULL,
	"address" text NOT NULL,
	"latitude" numeric(10, 7) NOT NULL,
	"longitude" numeric(10, 7) NOT NULL,
	"status" "station_status" DEFAULT 'ONLINE' NOT NULL,
	"fill_percentage" smallint DEFAULT 0 NOT NULL,
	"accepted_materials" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"schedule" varchar(120),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "recycling_stations_code_unique" UNIQUE("code")
);
--> statement-breakpoint
CREATE TABLE "redemptions" (
	"id" serial PRIMARY KEY NOT NULL,
	"user_id" integer NOT NULL,
	"reward_id" integer NOT NULL,
	"unique_uuid" uuid NOT NULL,
	"coupon_code" varchar(10),
	"qr_payload" text,
	"qr_hmac" varchar(64) NOT NULL,
	"status" "redemption_status" DEFAULT 'ACTIVE' NOT NULL,
	"points_spent" integer NOT NULL,
	"used_at" timestamp with time zone,
	"expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "redemptions_unique_uuid_unique" UNIQUE("unique_uuid"),
	CONSTRAINT "redemptions_coupon_code_unique" UNIQUE("coupon_code")
);
--> statement-breakpoint
CREATE TABLE "rewards" (
	"id" serial PRIMARY KEY NOT NULL,
	"brand" varchar(120) NOT NULL,
	"title" varchar(180) NOT NULL,
	"subtitle" text,
	"category" "reward_category" NOT NULL,
	"points_cost" integer NOT NULL,
	"original_price" numeric(8, 2),
	"redemption_type" "redemption_type" NOT NULL,
	"image_url" text,
	"logo_url" text,
	"terms" text,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" serial PRIMARY KEY NOT NULL,
	"name" varchar(120) NOT NULL,
	"email" varchar(255) NOT NULL,
	"password" varchar(255) NOT NULL,
	"sector" varchar(120),
	"points_balance" integer DEFAULT 0 NOT NULL,
	"total_kg_recovered" numeric(8, 2) DEFAULT '0.00' NOT NULL,
	"total_containers_diverted" integer DEFAULT 0 NOT NULL,
	"avatar_url" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "deliveries" ADD CONSTRAINT "deliveries_station_id_recycling_stations_id_fk" FOREIGN KEY ("station_id") REFERENCES "public"."recycling_stations"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delivery_items" ADD CONSTRAINT "delivery_items_delivery_id_deliveries_id_fk" FOREIGN KEY ("delivery_id") REFERENCES "public"."deliveries"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "point_transactions" ADD CONSTRAINT "point_transactions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redemptions" ADD CONSTRAINT "redemptions_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "redemptions" ADD CONSTRAINT "redemptions_reward_id_rewards_id_fk" FOREIGN KEY ("reward_id") REFERENCES "public"."rewards"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "deliveries_user_id_idx" ON "deliveries" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "deliveries_station_id_idx" ON "deliveries" USING btree ("station_id");--> statement-breakpoint
CREATE INDEX "deliveries_created_at_idx" ON "deliveries" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "delivery_items_delivery_id_idx" ON "delivery_items" USING btree ("delivery_id");--> statement-breakpoint
CREATE INDEX "point_transactions_user_id_idx" ON "point_transactions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "point_transactions_created_at_idx" ON "point_transactions" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "recycling_stations_zone_idx" ON "recycling_stations" USING btree ("zone");--> statement-breakpoint
CREATE INDEX "redemptions_user_id_idx" ON "redemptions" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "redemptions_reward_id_idx" ON "redemptions" USING btree ("reward_id");--> statement-breakpoint
CREATE INDEX "redemptions_status_idx" ON "redemptions" USING btree ("status");