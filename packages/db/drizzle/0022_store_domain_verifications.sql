ALTER TABLE "skateshop"."store_domains" ADD CONSTRAINT "store_domains_id_storeId_unique" UNIQUE("id","store_id");--> statement-breakpoint
CREATE TABLE "skateshop"."store_domain_verifications" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"domain_id" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "skateshop"."store_domain_verifications" ADD CONSTRAINT "store_domain_verifications_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "skateshop"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."store_domain_verifications" ADD CONSTRAINT "store_domain_verifications_domain_fk" FOREIGN KEY ("domain_id","store_id") REFERENCES "skateshop"."store_domains"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "store_domain_verifications_created_at_index" ON "skateshop"."store_domain_verifications" USING btree ("created_at");
