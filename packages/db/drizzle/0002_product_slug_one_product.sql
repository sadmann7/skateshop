CREATE EXTENSION IF NOT EXISTS btree_gist;--> statement-breakpoint
ALTER TABLE "product_translations" ADD CONSTRAINT "product_translations_slug_one_product" EXCLUDE USING gist ("store_id" WITH =, "slug" WITH =, "product_id" WITH <>);
