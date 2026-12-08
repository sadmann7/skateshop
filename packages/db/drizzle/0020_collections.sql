CREATE TABLE "skateshop"."collection_translations" (
	"collection_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"locale" text NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"slug" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "collection_translations_collection_id_locale_pk" PRIMARY KEY("collection_id","locale"),
	CONSTRAINT "collection_translations_storeId_locale_slug_unique" UNIQUE("store_id","locale","slug"),
	CONSTRAINT "collection_translations_slug_format" CHECK ("skateshop"."collection_translations"."slug" ~ '^[^/?#%[:space:]]+$' and "skateshop"."collection_translations"."slug" not in ('.', '..'))
);
--> statement-breakpoint
CREATE TABLE "skateshop"."collections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "collections_id_storeId_unique" UNIQUE("id","store_id")
);
--> statement-breakpoint
CREATE TABLE "skateshop"."product_collections" (
	"collection_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_collections_collection_id_product_id_pk" PRIMARY KEY("collection_id","product_id")
);
--> statement-breakpoint
ALTER TABLE "skateshop"."product_translations" DROP CONSTRAINT "product_translations_slug_format";--> statement-breakpoint
UPDATE "skateshop"."product_translations" SET "slug" = "slug" || '-' || left("product_id"::text, 8) WHERE "slug" IN ('collections', 'search');--> statement-breakpoint
ALTER TABLE "skateshop"."collection_translations" ADD CONSTRAINT "collection_translations_collection_fk" FOREIGN KEY ("collection_id","store_id") REFERENCES "skateshop"."collections"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."collections" ADD CONSTRAINT "collections_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "skateshop"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."product_collections" ADD CONSTRAINT "product_collections_collection_fk" FOREIGN KEY ("collection_id","store_id") REFERENCES "skateshop"."collections"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."product_collections" ADD CONSTRAINT "product_collections_product_fk" FOREIGN KEY ("product_id","store_id") REFERENCES "skateshop"."products"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "collections_store_id_position_index" ON "skateshop"."collections" USING btree ("store_id","position");--> statement-breakpoint
CREATE INDEX "product_collections_product_id_index" ON "skateshop"."product_collections" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "product_collections_collection_id_position_index" ON "skateshop"."product_collections" USING btree ("collection_id","position");--> statement-breakpoint
ALTER TABLE "skateshop"."product_translations" ADD CONSTRAINT "product_translations_slug_format" CHECK ("skateshop"."product_translations"."slug" ~ '^[^/?#%[:space:]]+$' and "skateshop"."product_translations"."slug" not in ('.', '..', 'checkout', 'cart', 'collections', 'search'));--> statement-breakpoint
ALTER TABLE "skateshop"."collection_translations" ADD CONSTRAINT "collection_translations_slug_one_collection" EXCLUDE USING gist ("store_id" WITH =, "slug" WITH =, "collection_id" WITH <>);