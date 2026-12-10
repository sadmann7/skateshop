CREATE TYPE "skateshop"."store_post_status" AS ENUM('draft', 'published');--> statement-breakpoint
CREATE TABLE "skateshop"."store_post_translations" (
	"post_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"locale" text NOT NULL,
	"title" text NOT NULL,
	"slug" text NOT NULL,
	"excerpt" text DEFAULT '' NOT NULL,
	"body" text DEFAULT '' NOT NULL,
	"cover_image_alt" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "store_post_translations_post_id_locale_pk" PRIMARY KEY("post_id","locale"),
	CONSTRAINT "store_post_translations_storeId_locale_slug_unique" UNIQUE("store_id","locale","slug"),
	CONSTRAINT "store_post_translations_slug_format" CHECK ("skateshop"."store_post_translations"."slug" ~ '^[^/?#%[:space:]]+$' and "skateshop"."store_post_translations"."slug" not in ('.', '..'))
);
--> statement-breakpoint
CREATE TABLE "skateshop"."store_posts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"status" "skateshop"."store_post_status" DEFAULT 'draft' NOT NULL,
	"published_at" timestamp with time zone,
	"cover_image_url" text,
	"cover_image_key" text,
	"author_name" text,
	"tags" text[] DEFAULT '{}'::text[] NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "store_posts_id_storeId_unique" UNIQUE("id","store_id"),
	CONSTRAINT "store_posts_published_at_required" CHECK ("skateshop"."store_posts"."status" <> 'published' or "skateshop"."store_posts"."published_at" is not null)
);
--> statement-breakpoint
ALTER TABLE "skateshop"."store_post_translations" ADD CONSTRAINT "store_post_translations_post_fk" FOREIGN KEY ("post_id","store_id") REFERENCES "skateshop"."store_posts"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."store_posts" ADD CONSTRAINT "store_posts_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "skateshop"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "store_posts_store_id_status_published_at_index" ON "skateshop"."store_posts" USING btree ("store_id","status","published_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "store_posts_tags_index" ON "skateshop"."store_posts" USING gin ("tags");