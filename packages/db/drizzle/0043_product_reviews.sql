CREATE TABLE "skateshop"."product_reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"product_id" uuid NOT NULL,
	"order_id" uuid NOT NULL,
	"rating" integer NOT NULL,
	"body" text,
	"author_name" text NOT NULL,
	"locale" text NOT NULL,
	"hidden_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_reviews_orderId_productId_unique" UNIQUE("order_id","product_id"),
	CONSTRAINT "product_reviews_rating_range" CHECK ("skateshop"."product_reviews"."rating" between 1 and 5),
	CONSTRAINT "product_reviews_body_length" CHECK ("skateshop"."product_reviews"."body" is null or length("skateshop"."product_reviews"."body") between 1 and 2000),
	CONSTRAINT "product_reviews_author_name_length" CHECK (length("skateshop"."product_reviews"."author_name") between 1 and 60)
);
--> statement-breakpoint
ALTER TABLE "skateshop"."product_reviews" ADD CONSTRAINT "product_reviews_product_fk" FOREIGN KEY ("product_id","store_id") REFERENCES "skateshop"."products"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."product_reviews" ADD CONSTRAINT "product_reviews_order_fk" FOREIGN KEY ("order_id","store_id") REFERENCES "skateshop"."orders"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "product_reviews_store_id_created_at_index" ON "skateshop"."product_reviews" USING btree ("store_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "product_reviews_visible_index" ON "skateshop"."product_reviews" USING btree ("store_id","product_id","created_at" DESC NULLS LAST) WHERE "skateshop"."product_reviews"."hidden_at" is null;