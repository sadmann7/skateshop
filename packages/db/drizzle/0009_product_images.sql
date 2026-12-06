CREATE TABLE "skateshop"."product_images" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"key" text NOT NULL,
	"url" text NOT NULL,
	"alt" text,
	"position" integer DEFAULT 0 NOT NULL,
	"width" integer,
	"height" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_images_key_unique" UNIQUE("key"),
	CONSTRAINT "product_images_size_positive" CHECK ("skateshop"."product_images"."width" > 0 and "skateshop"."product_images"."height" > 0)
);
--> statement-breakpoint
ALTER TABLE "skateshop"."product_images" ADD CONSTRAINT "product_images_product_fk" FOREIGN KEY ("product_id","store_id") REFERENCES "skateshop"."products"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "product_images_product_id_position_index" ON "skateshop"."product_images" USING btree ("product_id","position");