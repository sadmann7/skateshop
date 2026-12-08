ALTER TYPE "skateshop"."order_email_kind" ADD VALUE 'abandoned_cart';--> statement-breakpoint
ALTER TYPE "skateshop"."order_email_kind" ADD VALUE 'low_stock';--> statement-breakpoint
ALTER TABLE "skateshop"."stores" ADD COLUMN "has_abandoned_cart_reminders" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "skateshop"."stores" ADD COLUMN "low_stock_threshold" integer;--> statement-breakpoint
ALTER TABLE "skateshop"."stores" ADD CONSTRAINT "stores_low_stock_threshold_range" CHECK ("skateshop"."stores"."low_stock_threshold" between 1 and 10000);