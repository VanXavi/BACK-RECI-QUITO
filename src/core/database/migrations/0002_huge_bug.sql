ALTER TABLE "redemptions" RENAME COLUMN "qr_hmac" TO "qr_signature";--> statement-breakpoint
DROP INDEX "redemptions_status_idx";--> statement-breakpoint
ALTER TABLE "rewards" ADD COLUMN "promo_price" numeric(8, 2);--> statement-breakpoint
CREATE UNIQUE INDEX "deliveries_qr_session_token_uq" ON "deliveries" USING btree ("qr_session_token");--> statement-breakpoint
CREATE INDEX "point_transactions_reference_idx" ON "point_transactions" USING btree ("reference_type","reference_id");--> statement-breakpoint
CREATE INDEX "recycling_stations_status_idx" ON "recycling_stations" USING btree ("status");--> statement-breakpoint
CREATE INDEX "recycling_stations_lat_lng_idx" ON "recycling_stations" USING btree ("latitude","longitude");--> statement-breakpoint
CREATE INDEX "redemptions_user_status_idx" ON "redemptions" USING btree ("user_id","status");