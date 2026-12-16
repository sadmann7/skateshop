ALTER TABLE "skateshop"."orders" ADD COLUMN "stripe_tax_calculation_id" text;--> statement-breakpoint
ALTER TABLE "skateshop"."orders" ADD COLUMN "stripe_tax_transaction_id" text;--> statement-breakpoint
ALTER TABLE "skateshop"."orders" ADD COLUMN "tax_reversed_amount" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "skateshop"."orders" ADD CONSTRAINT "orders_tax_reversed_non_negative" CHECK ("skateshop"."orders"."tax_reversed_amount" >= 0);