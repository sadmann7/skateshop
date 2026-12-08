CREATE TYPE "skateshop"."order_refund_source" AS ENUM('dashboard', 'stripe');--> statement-breakpoint
CREATE TYPE "skateshop"."order_refund_status" AS ENUM('pending', 'succeeded', 'failed');--> statement-breakpoint
CREATE TABLE "skateshop"."order_refunds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"source" "skateshop"."order_refund_source" NOT NULL,
	"status" "skateshop"."order_refund_status" DEFAULT 'pending' NOT NULL,
	"stripe_refund_id" text,
	"amount" integer NOT NULL,
	"reason" text,
	"items" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"restock" boolean DEFAULT false NOT NULL,
	"cancel" boolean DEFAULT false NOT NULL,
	"created_by" text,
	"applied_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "order_refunds_stripeRefundId_unique" UNIQUE("stripe_refund_id"),
	CONSTRAINT "order_refunds_amount_non_negative" CHECK ("skateshop"."order_refunds"."amount" >= 0)
);
--> statement-breakpoint
ALTER TABLE "skateshop"."order_items" ADD COLUMN "refunded_quantity" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "skateshop"."order_items" ADD COLUMN "restocked_quantity" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "skateshop"."orders" ADD COLUMN "canceled_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "skateshop"."order_refunds" ADD CONSTRAINT "order_refunds_order_fk" FOREIGN KEY ("order_id","store_id") REFERENCES "skateshop"."orders"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "order_refunds_order_id_index" ON "skateshop"."order_refunds" USING btree ("order_id");--> statement-breakpoint
ALTER TABLE "skateshop"."order_items" ADD CONSTRAINT "order_items_refunded_quantity_range" CHECK ("skateshop"."order_items"."refunded_quantity" between 0 and "skateshop"."order_items"."quantity" and "skateshop"."order_items"."restocked_quantity" between 0 and "skateshop"."order_items"."quantity");--> statement-breakpoint
UPDATE "skateshop"."order_items" AS "item" SET "refunded_quantity" = "item"."quantity", "restocked_quantity" = CASE WHEN "order"."shipped_at" IS NULL THEN "item"."quantity" ELSE 0 END FROM "skateshop"."orders" AS "order" WHERE "order"."id" = "item"."order_id" AND "order"."status" = 'refunded';--> statement-breakpoint
UPDATE "skateshop"."order_items" AS "item" SET "restocked_quantity" = "item"."quantity" FROM "skateshop"."orders" AS "order" WHERE "order"."id" = "item"."order_id" AND "order"."status" = 'canceled';
