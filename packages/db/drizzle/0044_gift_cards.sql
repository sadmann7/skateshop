CREATE TYPE "skateshop"."gift_card_transaction_kind" AS ENUM('issued', 'redeemed', 'released', 'restored', 'voided');--> statement-breakpoint
ALTER TYPE "skateshop"."order_email_kind" ADD VALUE 'gift_card';--> statement-breakpoint
CREATE TABLE "skateshop"."gift_card_transactions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"gift_card_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"kind" "skateshop"."gift_card_transaction_kind" NOT NULL,
	"amount" integer NOT NULL,
	"order_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gift_card_transactions_amount_sign" CHECK (("skateshop"."gift_card_transactions"."kind" in ('issued', 'released', 'restored') and "skateshop"."gift_card_transactions"."amount" > 0) or ("skateshop"."gift_card_transactions"."kind" in ('redeemed', 'voided') and "skateshop"."gift_card_transactions"."amount" < 0))
);
--> statement-breakpoint
CREATE TABLE "skateshop"."gift_cards" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"code" text NOT NULL,
	"currency" text NOT NULL,
	"initial_amount" integer NOT NULL,
	"balance" integer NOT NULL,
	"order_id" uuid,
	"recipient_email" text,
	"recipient_name" text,
	"sender_name" text,
	"message" text,
	"locale" text NOT NULL,
	"activated_at" timestamp with time zone,
	"disabled_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "gift_cards_storeId_code_unique" UNIQUE("store_id","code"),
	CONSTRAINT "gift_cards_id_storeId_unique" UNIQUE("id","store_id"),
	CONSTRAINT "gift_cards_code_format" CHECK ("skateshop"."gift_cards"."code" ~ '^[A-Z0-9]{4}(-[A-Z0-9]{4}){3}$'),
	CONSTRAINT "gift_cards_currency_format" CHECK ("skateshop"."gift_cards"."currency" ~ '^[a-z]{3}$'),
	CONSTRAINT "gift_cards_balance_range" CHECK ("skateshop"."gift_cards"."initial_amount" > 0 and "skateshop"."gift_cards"."balance" between 0 and "skateshop"."gift_cards"."initial_amount"),
	CONSTRAINT "gift_cards_message_length" CHECK ("skateshop"."gift_cards"."message" is null or length("skateshop"."gift_cards"."message") between 1 and 500)
);
--> statement-breakpoint
ALTER TABLE "skateshop"."orders" ADD COLUMN "gift_card_total" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "skateshop"."stores" ADD COLUMN "has_gift_cards" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "skateshop"."stores" ADD COLUMN "gift_card_amounts" integer[] DEFAULT '{}'::integer[] NOT NULL;--> statement-breakpoint
ALTER TABLE "skateshop"."gift_card_transactions" ADD CONSTRAINT "gift_card_transactions_gift_card_fk" FOREIGN KEY ("gift_card_id","store_id") REFERENCES "skateshop"."gift_cards"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."gift_card_transactions" ADD CONSTRAINT "gift_card_transactions_order_fk" FOREIGN KEY ("order_id","store_id") REFERENCES "skateshop"."orders"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."gift_cards" ADD CONSTRAINT "gift_cards_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "skateshop"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."gift_cards" ADD CONSTRAINT "gift_cards_order_fk" FOREIGN KEY ("order_id","store_id") REFERENCES "skateshop"."orders"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "gift_card_transactions_gift_card_id_created_at_index" ON "skateshop"."gift_card_transactions" USING btree ("gift_card_id","created_at");--> statement-breakpoint
CREATE INDEX "gift_card_transactions_order_id_index" ON "skateshop"."gift_card_transactions" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "gift_cards_store_id_created_at_index" ON "skateshop"."gift_cards" USING btree ("store_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "gift_cards_order_id_index" ON "skateshop"."gift_cards" USING btree ("order_id");--> statement-breakpoint
ALTER TABLE "skateshop"."orders" ADD CONSTRAINT "orders_gift_card_non_negative" CHECK ("skateshop"."orders"."gift_card_total" >= 0);--> statement-breakpoint
ALTER TABLE "skateshop"."stores" ADD CONSTRAINT "stores_gift_card_amounts_range" CHECK (cardinality("skateshop"."stores"."gift_card_amounts") <= 6 and 0 < all("skateshop"."stores"."gift_card_amounts"));