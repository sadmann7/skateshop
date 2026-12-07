CREATE TYPE "skateshop"."discount_kind" AS ENUM('percent', 'amount');--> statement-breakpoint
CREATE TABLE "skateshop"."discount_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"code" text NOT NULL,
	"kind" "skateshop"."discount_kind" NOT NULL,
	"percent_off" integer,
	"amount_off" integer,
	"currency" text NOT NULL,
	"minimum_amount" integer,
	"max_redemptions" integer,
	"expires_at" timestamp with time zone,
	"ended_at" timestamp with time zone,
	"deleted_at" timestamp with time zone,
	"stripe_account_id" text NOT NULL,
	"stripe_coupon_id" text NOT NULL,
	"stripe_promotion_code_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "discount_codes_stripePromotionCodeId_unique" UNIQUE("stripe_promotion_code_id"),
	CONSTRAINT "discount_codes_id_storeId_unique" UNIQUE("id","store_id"),
	CONSTRAINT "discount_codes_code_format" CHECK ("skateshop"."discount_codes"."code" ~ '^[A-Z0-9_-]{3,32}$'),
	CONSTRAINT "discount_codes_value" CHECK (("skateshop"."discount_codes"."kind" = 'percent' and "skateshop"."discount_codes"."percent_off" between 1 and 100 and "skateshop"."discount_codes"."amount_off" is null) or ("skateshop"."discount_codes"."kind" = 'amount' and "skateshop"."discount_codes"."amount_off" > 0 and "skateshop"."discount_codes"."percent_off" is null)),
	CONSTRAINT "discount_codes_limits_positive" CHECK ("skateshop"."discount_codes"."minimum_amount" > 0 and "skateshop"."discount_codes"."max_redemptions" > 0),
	CONSTRAINT "discount_codes_currency_format" CHECK ("skateshop"."discount_codes"."currency" ~ '^[a-z]{3}$')
);
--> statement-breakpoint
ALTER TABLE "skateshop"."orders" ADD COLUMN "discount_code_id" uuid;--> statement-breakpoint
ALTER TABLE "skateshop"."orders" ADD COLUMN "discount_code" text;--> statement-breakpoint
ALTER TABLE "skateshop"."orders" ADD COLUMN "discount_total" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "skateshop"."discount_codes" ADD CONSTRAINT "discount_codes_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "skateshop"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "discount_codes_store_id_index" ON "skateshop"."discount_codes" USING btree ("store_id");--> statement-breakpoint
CREATE UNIQUE INDEX "discount_codes_store_code_live" ON "skateshop"."discount_codes" USING btree ("store_id","code") WHERE "skateshop"."discount_codes"."deleted_at" is null;--> statement-breakpoint
ALTER TABLE "skateshop"."orders" ADD CONSTRAINT "orders_discount_code_fk" FOREIGN KEY ("discount_code_id","store_id") REFERENCES "skateshop"."discount_codes"("id","store_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."orders" ADD CONSTRAINT "orders_discount_non_negative" CHECK ("skateshop"."orders"."discount_total" >= 0);