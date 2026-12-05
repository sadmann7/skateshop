ALTER TABLE "stores" ADD COLUMN "country" text DEFAULT 'us' NOT NULL;--> statement-breakpoint
ALTER TABLE "stores" ADD CONSTRAINT "stores_country_format" CHECK ("stores"."country" ~ '^[a-z]{2}$');