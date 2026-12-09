CREATE TABLE "skateshop"."product_import_items" (
	"store_id" uuid NOT NULL,
	"file_hash" text NOT NULL,
	"handle" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_import_items_store_id_file_hash_handle_pk" PRIMARY KEY("store_id","file_hash","handle")
);
--> statement-breakpoint
ALTER TABLE "skateshop"."product_import_items" ADD CONSTRAINT "product_import_items_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "skateshop"."stores"("id") ON DELETE cascade ON UPDATE no action;