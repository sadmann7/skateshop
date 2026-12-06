ALTER TABLE "skateshop"."stores" ADD COLUMN "logo" text;--> statement-breakpoint
ALTER TABLE "skateshop"."stores" ADD COLUMN "logo_key" text;--> statement-breakpoint
ALTER TABLE "skateshop"."stores" ADD COLUMN "accent_color" text;--> statement-breakpoint
ALTER TABLE "skateshop"."stores" ADD COLUMN "cover_image" text;--> statement-breakpoint
ALTER TABLE "skateshop"."stores" ADD COLUMN "cover_image_key" text;--> statement-breakpoint
ALTER TABLE "skateshop"."stores" ADD COLUMN "cover_headline" jsonb;--> statement-breakpoint
ALTER TABLE "skateshop"."stores" ADD COLUMN "cover_tagline" jsonb;--> statement-breakpoint
ALTER TABLE "skateshop"."stores" ADD CONSTRAINT "stores_accent_color_format" CHECK ("skateshop"."stores"."accent_color" ~ '^#[0-9A-F]{6}$');