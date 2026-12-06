CREATE TABLE "skateshop"."shipping_rates" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"name" text NOT NULL,
	"amount" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shipping_rates_id_storeId_unique" UNIQUE("id","store_id"),
	CONSTRAINT "shipping_rates_amount_non_negative" CHECK ("skateshop"."shipping_rates"."amount" >= 0)
);
--> statement-breakpoint
ALTER TABLE "skateshop"."orders" ADD COLUMN "shipping_total" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "skateshop"."orders" ADD COLUMN "shipping_rate_name" text;--> statement-breakpoint
ALTER TABLE "skateshop"."orders" ADD COLUMN "tracking_number" text;--> statement-breakpoint
ALTER TABLE "skateshop"."orders" ADD COLUMN "refunded_amount" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "skateshop"."orders" ADD COLUMN "shipped_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "skateshop"."orders" ADD COLUMN "refunded_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "skateshop"."shipping_rates" ADD CONSTRAINT "shipping_rates_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "skateshop"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "shipping_rates_store_id_index" ON "skateshop"."shipping_rates" USING btree ("store_id");--> statement-breakpoint
ALTER TABLE "skateshop"."orders" ADD CONSTRAINT "orders_shipping_refund_non_negative" CHECK ("skateshop"."orders"."shipping_total" >= 0 and "skateshop"."orders"."refunded_amount" >= 0);