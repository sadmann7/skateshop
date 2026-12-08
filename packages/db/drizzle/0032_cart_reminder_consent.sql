CREATE TABLE "skateshop"."cart_reminder_opt_outs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"email" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cart_reminder_opt_outs_storeId_email_unique" UNIQUE("store_id","email"),
	CONSTRAINT "cart_reminder_opt_outs_email_lowercase" CHECK ("skateshop"."cart_reminder_opt_outs"."email" = lower("skateshop"."cart_reminder_opt_outs"."email"))
);
--> statement-breakpoint
ALTER TABLE "skateshop"."orders" ADD COLUMN "cart_email" text;--> statement-breakpoint
ALTER TABLE "skateshop"."orders" ADD COLUMN "cart_reminder_consent_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "skateshop"."cart_reminder_opt_outs" ADD CONSTRAINT "cart_reminder_opt_outs_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "skateshop"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."orders" ADD CONSTRAINT "orders_cart_reminder_consent_email" CHECK ("skateshop"."orders"."cart_reminder_consent_at" is null or "skateshop"."orders"."cart_email" is not null);