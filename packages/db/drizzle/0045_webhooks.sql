CREATE TYPE "skateshop"."webhook_delivery_status" AS ENUM('pending', 'succeeded', 'failed');--> statement-breakpoint
CREATE TYPE "skateshop"."webhook_endpoint_disabled_reason" AS ENUM('owner', 'failing');--> statement-breakpoint
CREATE TYPE "skateshop"."webhook_event_type" AS ENUM('order.paid', 'order.shipped', 'order.refunded', 'product.created', 'product.updated', 'inventory.updated', 'ping');--> statement-breakpoint
CREATE TABLE "skateshop"."webhook_deliveries" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"endpoint_id" uuid NOT NULL,
	"event_id" uuid NOT NULL,
	"status" "skateshop"."webhook_delivery_status" DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"max_attempts" integer NOT NULL,
	"next_attempt_at" timestamp with time zone DEFAULT now() NOT NULL,
	"claimed_at" timestamp with time zone,
	"last_attempt_at" timestamp with time zone,
	"last_status_code" integer,
	"last_error" text,
	"last_response_body" text,
	"last_duration_ms" integer,
	"delivered_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "webhook_deliveries_attempts_range" CHECK ("skateshop"."webhook_deliveries"."attempts" between 0 and "skateshop"."webhook_deliveries"."max_attempts")
);
--> statement-breakpoint
CREATE TABLE "skateshop"."webhook_endpoints" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"url" text NOT NULL,
	"description" text,
	"secret" text NOT NULL,
	"events" "skateshop"."webhook_event_type"[] NOT NULL,
	"api_version" text DEFAULT 'v1' NOT NULL,
	"consecutive_failures" integer DEFAULT 0 NOT NULL,
	"disabled_at" timestamp with time zone,
	"disabled_reason" "skateshop"."webhook_endpoint_disabled_reason",
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "webhook_endpoints_id_storeId_unique" UNIQUE("id","store_id"),
	CONSTRAINT "webhook_endpoints_url_length" CHECK (length("skateshop"."webhook_endpoints"."url") between 1 and 2048),
	CONSTRAINT "webhook_endpoints_disabled_reason" CHECK (("skateshop"."webhook_endpoints"."disabled_at" is null) = ("skateshop"."webhook_endpoints"."disabled_reason" is null))
);
--> statement-breakpoint
CREATE TABLE "skateshop"."webhook_events" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"type" "skateshop"."webhook_event_type" NOT NULL,
	"payload" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "webhook_events_id_storeId_unique" UNIQUE("id","store_id")
);
--> statement-breakpoint
ALTER TABLE "skateshop"."webhook_deliveries" ADD CONSTRAINT "webhook_deliveries_endpoint_fk" FOREIGN KEY ("endpoint_id","store_id") REFERENCES "skateshop"."webhook_endpoints"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."webhook_deliveries" ADD CONSTRAINT "webhook_deliveries_event_fk" FOREIGN KEY ("event_id","store_id") REFERENCES "skateshop"."webhook_events"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."webhook_endpoints" ADD CONSTRAINT "webhook_endpoints_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "skateshop"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."webhook_events" ADD CONSTRAINT "webhook_events_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "skateshop"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "webhook_deliveries_due_index" ON "skateshop"."webhook_deliveries" USING btree ("next_attempt_at") WHERE "skateshop"."webhook_deliveries"."status" = 'pending';--> statement-breakpoint
CREATE INDEX "webhook_deliveries_endpoint_id_created_at_index" ON "skateshop"."webhook_deliveries" USING btree ("endpoint_id","created_at" DESC NULLS LAST);--> statement-breakpoint
CREATE INDEX "webhook_deliveries_event_id_index" ON "skateshop"."webhook_deliveries" USING btree ("event_id");--> statement-breakpoint
CREATE INDEX "webhook_endpoints_store_id_created_at_index" ON "skateshop"."webhook_endpoints" USING btree ("store_id","created_at");--> statement-breakpoint
CREATE INDEX "webhook_events_created_at_index" ON "skateshop"."webhook_events" USING btree ("created_at");