ALTER TABLE "skateshop"."product_translations" DROP CONSTRAINT "product_translations_slug_format";--> statement-breakpoint
ALTER TABLE "skateshop"."orders" ALTER COLUMN "email" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "skateshop"."orders" ADD COLUMN "stripe_account_id" text;--> statement-breakpoint
UPDATE "skateshop"."orders" SET "stripe_account_id" = "stores"."stripe_account_id" FROM "skateshop"."stores" WHERE "stores"."id" = "orders"."store_id";--> statement-breakpoint
ALTER TABLE "skateshop"."orders" ALTER COLUMN "stripe_account_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "skateshop"."product_translations" ADD CONSTRAINT "product_translations_slug_format" CHECK ("skateshop"."product_translations"."slug" ~ '^[^/?#%[:space:]]+$' and "skateshop"."product_translations"."slug" not in ('.', '..', 'checkout'));