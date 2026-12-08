CREATE TYPE "skateshop"."store_section_kind" AS ENUM('announcement_bar', 'cover', 'featured_products', 'product_grid', 'image_with_text', 'rich_text');--> statement-breakpoint
CREATE TABLE "skateshop"."store_section_translations" (
	"section_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"locale" text NOT NULL,
	"content" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "store_section_translations_section_id_locale_pk" PRIMARY KEY("section_id","locale")
);
--> statement-breakpoint
CREATE TABLE "skateshop"."store_sections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"kind" "skateshop"."store_section_kind" NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"is_hidden" boolean DEFAULT false NOT NULL,
	"settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "store_sections_id_storeId_unique" UNIQUE("id","store_id"),
	CONSTRAINT "store_sections_position_non_negative" CHECK ("skateshop"."store_sections"."position" >= 0)
);
--> statement-breakpoint
ALTER TABLE "skateshop"."store_section_translations" ADD CONSTRAINT "store_section_translations_section_fk" FOREIGN KEY ("section_id","store_id") REFERENCES "skateshop"."store_sections"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."store_sections" ADD CONSTRAINT "store_sections_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "skateshop"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "store_section_translations_store_id_index" ON "skateshop"."store_section_translations" USING btree ("store_id");--> statement-breakpoint
CREATE INDEX "store_sections_store_id_position_index" ON "skateshop"."store_sections" USING btree ("store_id","position");