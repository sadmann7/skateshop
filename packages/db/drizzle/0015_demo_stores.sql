ALTER TABLE "skateshop"."stores" DROP CONSTRAINT "stores_stripeAccountId_unique";--> statement-breakpoint
ALTER TABLE "skateshop"."stores" ADD COLUMN "is_demo" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX "stores_stripe_account_id_index" ON "skateshop"."stores" USING btree ("stripe_account_id");--> statement-breakpoint
CREATE UNIQUE INDEX "stores_stripe_account_id_unique" ON "skateshop"."stores" USING btree ("stripe_account_id") WHERE not "skateshop"."stores"."is_demo";