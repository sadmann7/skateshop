CREATE TYPE "skateshop"."order_event_actor" AS ENUM('buyer', 'stripe', 'owner');--> statement-breakpoint
CREATE TYPE "skateshop"."order_event_kind" AS ENUM('placed', 'paid', 'expired', 'shipped', 'tracking_updated', 'note');--> statement-breakpoint
CREATE TABLE "skateshop"."order_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"order_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"kind" "skateshop"."order_event_kind" NOT NULL,
	"actor" "skateshop"."order_event_actor" NOT NULL,
	"user_id" text,
	"body" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "order_events_note_body" CHECK ("skateshop"."order_events"."kind" <> 'note' or length("skateshop"."order_events"."body") between 1 and 2000)
);
--> statement-breakpoint
ALTER TABLE "skateshop"."order_events" ADD CONSTRAINT "order_events_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "skateshop"."users"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."order_events" ADD CONSTRAINT "order_events_order_fk" FOREIGN KEY ("order_id","store_id") REFERENCES "skateshop"."orders"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "order_events_order_id_created_at_index" ON "skateshop"."order_events" USING btree ("order_id","created_at");--> statement-breakpoint
INSERT INTO "skateshop"."order_events" ("order_id", "store_id", "kind", "actor", "created_at")
SELECT "id", "store_id", 'placed', 'buyer', "created_at" FROM "skateshop"."orders";--> statement-breakpoint
INSERT INTO "skateshop"."order_events" ("order_id", "store_id", "kind", "actor", "created_at")
SELECT "id", "store_id", 'paid', 'stripe', "paid_at" FROM "skateshop"."orders" WHERE "paid_at" IS NOT NULL;--> statement-breakpoint
INSERT INTO "skateshop"."order_events" ("order_id", "store_id", "kind", "actor", "user_id", "body", "created_at")
SELECT o."id", o."store_id", 'shipped', 'owner', s."owner_id", o."tracking_number", o."shipped_at"
FROM "skateshop"."orders" o JOIN "skateshop"."stores" s ON s."id" = o."store_id"
WHERE o."shipped_at" IS NOT NULL;--> statement-breakpoint
INSERT INTO "skateshop"."order_events" ("order_id", "store_id", "kind", "actor", "created_at")
SELECT "id", "store_id", 'expired', 'stripe', "updated_at" FROM "skateshop"."orders"
WHERE "status" = 'canceled' AND "paid_at" IS NULL;
