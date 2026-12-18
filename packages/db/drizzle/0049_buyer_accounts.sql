CREATE TABLE "skateshop"."buyer_addresses" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"buyer_id" uuid NOT NULL,
	"name" text NOT NULL,
	"line1" text NOT NULL,
	"line2" text,
	"city" text NOT NULL,
	"state" text,
	"postal_code" text NOT NULL,
	"country" text NOT NULL,
	"is_default" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "buyer_addresses_country_code" CHECK ("skateshop"."buyer_addresses"."country" ~ '^[A-Z]{2}$')
);
--> statement-breakpoint
CREATE TABLE "skateshop"."buyer_sessions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"buyer_id" uuid NOT NULL,
	"token_hash" text NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "buyer_sessions_tokenHash_unique" UNIQUE("token_hash")
);
--> statement-breakpoint
CREATE TABLE "skateshop"."buyer_sign_in_codes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"email" text NOT NULL,
	"code_hash" text NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"expires_at" timestamp with time zone NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "buyer_sign_in_codes_storeId_email_unique" UNIQUE("store_id","email"),
	CONSTRAINT "buyer_sign_in_codes_email_lowercase" CHECK ("skateshop"."buyer_sign_in_codes"."email" = lower("skateshop"."buyer_sign_in_codes"."email")),
	CONSTRAINT "buyer_sign_in_codes_attempts_non_negative" CHECK ("skateshop"."buyer_sign_in_codes"."attempts" >= 0)
);
--> statement-breakpoint
CREATE TABLE "skateshop"."buyers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"email" text NOT NULL,
	"stripe_account_id" text,
	"stripe_customer_id" text,
	"last_sign_in_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "buyers_storeId_email_unique" UNIQUE("store_id","email"),
	CONSTRAINT "buyers_id_storeId_unique" UNIQUE("id","store_id"),
	CONSTRAINT "buyers_email_lowercase" CHECK ("skateshop"."buyers"."email" = lower("skateshop"."buyers"."email")),
	CONSTRAINT "buyers_stripe_customer_account" CHECK ("skateshop"."buyers"."stripe_customer_id" is null or "skateshop"."buyers"."stripe_account_id" is not null)
);
--> statement-breakpoint
ALTER TABLE "skateshop"."buyer_addresses" ADD CONSTRAINT "buyer_addresses_buyer_fk" FOREIGN KEY ("buyer_id","store_id") REFERENCES "skateshop"."buyers"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."buyer_sessions" ADD CONSTRAINT "buyer_sessions_buyer_fk" FOREIGN KEY ("buyer_id","store_id") REFERENCES "skateshop"."buyers"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."buyer_sign_in_codes" ADD CONSTRAINT "buyer_sign_in_codes_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "skateshop"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."buyers" ADD CONSTRAINT "buyers_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "skateshop"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "buyer_addresses_buyer_id_index" ON "skateshop"."buyer_addresses" USING btree ("buyer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "buyer_addresses_one_default" ON "skateshop"."buyer_addresses" USING btree ("buyer_id") WHERE "skateshop"."buyer_addresses"."is_default";--> statement-breakpoint
CREATE INDEX "buyer_sessions_buyer_id_index" ON "skateshop"."buyer_sessions" USING btree ("buyer_id");--> statement-breakpoint
CREATE INDEX "buyer_sessions_expires_at_index" ON "skateshop"."buyer_sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "buyer_sign_in_codes_expires_at_index" ON "skateshop"."buyer_sign_in_codes" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "orders_store_id_lower_email_index" ON "skateshop"."orders" USING btree ("store_id",lower("email"));