CREATE TYPE "skateshop"."shipping_rate_kind" AS ENUM('delivery', 'pickup');--> statement-breakpoint
ALTER TABLE "skateshop"."shipping_rates" ADD COLUMN "kind" "skateshop"."shipping_rate_kind" DEFAULT 'delivery' NOT NULL;--> statement-breakpoint
UPDATE "skateshop"."shipping_rates" SET "kind" = 'pickup' WHERE "name" ~* '(pick[ -]?up|recogida|abholung|استلام من)';
