CREATE TYPE "skateshop"."store_page_kind" AS ENUM('terms', 'privacy', 'refund', 'shipping');--> statement-breakpoint
ALTER TABLE "skateshop"."store_pages" ADD COLUMN "kind" "skateshop"."store_page_kind";--> statement-breakpoint
ALTER TABLE "skateshop"."store_pages" ADD CONSTRAINT "store_pages_storeId_kind_unique" UNIQUE("store_id","kind");