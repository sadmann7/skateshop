CREATE TABLE "skateshop"."store_domains" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"hostname" text NOT NULL,
	"verified_at" timestamp with time zone,
	"verify_requested_at" timestamp with time zone,
	"removed_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "store_domains_hostname_format" CHECK (length("skateshop"."store_domains"."hostname") <= 253 and "skateshop"."store_domains"."hostname" ~ '^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{0,61}[a-z0-9]$')
);
--> statement-breakpoint
ALTER TABLE "skateshop"."store_domains" ADD CONSTRAINT "store_domains_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "skateshop"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "store_domains_store_id_created_at_index" ON "skateshop"."store_domains" USING btree ("store_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "store_domains_hostname_active" ON "skateshop"."store_domains" USING btree ("hostname") WHERE "skateshop"."store_domains"."removed_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "store_domains_store_active" ON "skateshop"."store_domains" USING btree ("store_id") WHERE "skateshop"."store_domains"."removed_at" is null;