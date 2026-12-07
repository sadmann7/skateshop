CREATE TYPE "skateshop"."order_email_kind" AS ENUM('new_order', 'order_confirmation', 'order_shipped', 'order_refunded');--> statement-breakpoint
CREATE TABLE "skateshop"."order_emails" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"kind" "skateshop"."order_email_kind" NOT NULL,
	"key" text NOT NULL,
	"amount" integer,
	"claimed_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	"skipped_at" timestamp with time zone,
	"failed_at" timestamp with time zone,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "order_emails_orderId_key_unique" UNIQUE("order_id","key"),
	CONSTRAINT "order_emails_amount_non_negative" CHECK ("skateshop"."order_emails"."amount" is null or "skateshop"."order_emails"."amount" >= 0)
);
--> statement-breakpoint
ALTER TABLE "skateshop"."order_emails" ADD CONSTRAINT "order_emails_order_fk" FOREIGN KEY ("order_id","store_id") REFERENCES "skateshop"."orders"("id","store_id") ON DELETE cascade ON UPDATE no action;