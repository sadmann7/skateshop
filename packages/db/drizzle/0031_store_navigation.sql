CREATE TYPE "skateshop"."store_link_placement" AS ENUM('header', 'footer', 'social');--> statement-breakpoint
CREATE TYPE "skateshop"."store_link_target_kind" AS ENUM('page', 'product', 'collection', 'path', 'url');--> statement-breakpoint
CREATE TABLE "skateshop"."store_links" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"placement" "skateshop"."store_link_placement" NOT NULL,
	"group_name" text,
	"group_labels" jsonb,
	"group_position" integer DEFAULT 0 NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"label" text NOT NULL,
	"labels" jsonb,
	"target_kind" "skateshop"."store_link_target_kind" NOT NULL,
	"page_id" uuid,
	"product_id" uuid,
	"collection_id" uuid,
	"url" text,
	"is_visible" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "store_links_target_valid" CHECK ((
        ("skateshop"."store_links"."target_kind" = 'page' and "skateshop"."store_links"."page_id" is not null and "skateshop"."store_links"."product_id" is null and "skateshop"."store_links"."collection_id" is null and "skateshop"."store_links"."url" is null)
        or ("skateshop"."store_links"."target_kind" = 'product' and "skateshop"."store_links"."product_id" is not null and "skateshop"."store_links"."page_id" is null and "skateshop"."store_links"."collection_id" is null and "skateshop"."store_links"."url" is null)
        or ("skateshop"."store_links"."target_kind" = 'collection' and "skateshop"."store_links"."collection_id" is not null and "skateshop"."store_links"."page_id" is null and "skateshop"."store_links"."product_id" is null and "skateshop"."store_links"."url" is null)
        or ("skateshop"."store_links"."target_kind" = 'path' and "skateshop"."store_links"."url" is not null and "skateshop"."store_links"."url" ~ '^/' and "skateshop"."store_links"."url" !~ '^//' and "skateshop"."store_links"."page_id" is null and "skateshop"."store_links"."product_id" is null and "skateshop"."store_links"."collection_id" is null)
        or ("skateshop"."store_links"."target_kind" = 'url' and "skateshop"."store_links"."url" is not null and "skateshop"."store_links"."url" ~* '^https://' and "skateshop"."store_links"."page_id" is null and "skateshop"."store_links"."product_id" is null and "skateshop"."store_links"."collection_id" is null)
      )),
	CONSTRAINT "store_links_position_non_negative" CHECK ("skateshop"."store_links"."position" >= 0 and "skateshop"."store_links"."group_position" >= 0)
);
--> statement-breakpoint
CREATE TABLE "skateshop"."store_page_translations" (
	"page_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"locale" text NOT NULL,
	"title" text NOT NULL,
	"slug" text NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "store_page_translations_page_id_locale_pk" PRIMARY KEY("page_id","locale"),
	CONSTRAINT "store_page_translations_storeId_locale_slug_unique" UNIQUE("store_id","locale","slug"),
	CONSTRAINT "store_page_translations_slug_format" CHECK ("skateshop"."store_page_translations"."slug" ~ '^[^/?#%[:space:]]+$' and "skateshop"."store_page_translations"."slug" not in ('.', '..'))
);
--> statement-breakpoint
CREATE TABLE "skateshop"."store_pages" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"is_visible" boolean DEFAULT true NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "store_pages_id_storeId_unique" UNIQUE("id","store_id")
);
--> statement-breakpoint
ALTER TABLE "skateshop"."store_links" ADD CONSTRAINT "store_links_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "skateshop"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."store_links" ADD CONSTRAINT "store_links_page_fk" FOREIGN KEY ("page_id","store_id") REFERENCES "skateshop"."store_pages"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."store_links" ADD CONSTRAINT "store_links_product_fk" FOREIGN KEY ("product_id","store_id") REFERENCES "skateshop"."products"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."store_links" ADD CONSTRAINT "store_links_collection_fk" FOREIGN KEY ("collection_id","store_id") REFERENCES "skateshop"."collections"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."store_page_translations" ADD CONSTRAINT "store_page_translations_page_fk" FOREIGN KEY ("page_id","store_id") REFERENCES "skateshop"."store_pages"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."store_pages" ADD CONSTRAINT "store_pages_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "skateshop"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "store_links_store_id_placement_group_position_position_index" ON "skateshop"."store_links" USING btree ("store_id","placement","group_position","position");--> statement-breakpoint
CREATE INDEX "store_links_page_id_index" ON "skateshop"."store_links" USING btree ("page_id");--> statement-breakpoint
CREATE INDEX "store_links_product_id_index" ON "skateshop"."store_links" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "store_links_collection_id_index" ON "skateshop"."store_links" USING btree ("collection_id");--> statement-breakpoint
CREATE INDEX "store_pages_store_id_position_index" ON "skateshop"."store_pages" USING btree ("store_id","position");
--> statement-breakpoint
ALTER TABLE "skateshop"."store_page_translations" ADD CONSTRAINT "store_page_translations_slug_one_page" EXCLUDE USING gist ("store_id" WITH =, "slug" WITH =, "page_id" WITH <>);
