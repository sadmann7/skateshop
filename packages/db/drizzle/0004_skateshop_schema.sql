CREATE SCHEMA IF NOT EXISTS "skateshop";
--> statement-breakpoint
ALTER TYPE "public"."order_status" SET SCHEMA "skateshop";--> statement-breakpoint
ALTER TYPE "public"."product_status" SET SCHEMA "skateshop";--> statement-breakpoint
ALTER TABLE "public"."order_items" SET SCHEMA "skateshop";
--> statement-breakpoint
ALTER TABLE "public"."orders" SET SCHEMA "skateshop";
--> statement-breakpoint
ALTER TABLE "public"."product_translations" SET SCHEMA "skateshop";
--> statement-breakpoint
ALTER TABLE "public"."products" SET SCHEMA "skateshop";
--> statement-breakpoint
ALTER TABLE "public"."variants" SET SCHEMA "skateshop";
--> statement-breakpoint
ALTER TABLE "public"."stores" SET SCHEMA "skateshop";
--> statement-breakpoint
ALTER TABLE "public"."users" SET SCHEMA "skateshop";
