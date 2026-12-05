ALTER TABLE "product_translations" DROP CONSTRAINT "product_translations_slug_format";--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "email" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "orders" ADD COLUMN "stripe_account_id" text;--> statement-breakpoint
UPDATE "orders" SET "stripe_account_id" = "stores"."stripe_account_id" FROM "stores" WHERE "stores"."id" = "orders"."store_id";--> statement-breakpoint
ALTER TABLE "orders" ALTER COLUMN "stripe_account_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "product_translations" ADD CONSTRAINT "product_translations_slug_format" CHECK ("product_translations"."slug" ~ '^[^/?#%[:space:]]+$' and "product_translations"."slug" not in ('.', '..', 'checkout'));