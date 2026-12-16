CREATE TYPE "skateshop"."api_key_scope" AS ENUM('products:read', 'products:write', 'orders:read', 'orders:write');--> statement-breakpoint
CREATE TABLE "skateshop"."api_keys" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"name" text NOT NULL,
	"hint" text NOT NULL,
	"hash" text NOT NULL,
	"scopes" "skateshop"."api_key_scope"[] NOT NULL,
	"created_by" text,
	"last_used_at" timestamp with time zone,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "api_keys_hash_unique" UNIQUE("hash"),
	CONSTRAINT "api_keys_name_length" CHECK (length("skateshop"."api_keys"."name") between 1 and 60),
	CONSTRAINT "api_keys_scopes_present" CHECK (cardinality("skateshop"."api_keys"."scopes") > 0)
);
--> statement-breakpoint
ALTER TABLE "skateshop"."api_keys" ADD CONSTRAINT "api_keys_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "skateshop"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."api_keys" ADD CONSTRAINT "api_keys_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "skateshop"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "api_keys_store_id_created_at_index" ON "skateshop"."api_keys" USING btree ("store_id","created_at" DESC NULLS LAST);