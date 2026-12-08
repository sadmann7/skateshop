ALTER TABLE "skateshop"."orders" ADD COLUMN "tax_total" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "skateshop"."stores" ADD COLUMN "is_tax_enabled" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "skateshop"."stores" ADD COLUMN "tax_code" text;--> statement-breakpoint
ALTER TABLE "skateshop"."orders" ADD CONSTRAINT "orders_tax_non_negative" CHECK ("skateshop"."orders"."tax_total" >= 0);--> statement-breakpoint
ALTER TABLE "skateshop"."stores" ADD CONSTRAINT "stores_tax_code_format" CHECK ("skateshop"."stores"."tax_code" ~ '^txcd_[0-9]{8}$');