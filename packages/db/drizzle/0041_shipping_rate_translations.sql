CREATE TABLE "skateshop"."shipping_rate_translations" (
	"rate_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"locale" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "shipping_rate_translations_rate_id_locale_pk" PRIMARY KEY("rate_id","locale")
);
--> statement-breakpoint
ALTER TABLE "skateshop"."shipping_rate_translations" ADD CONSTRAINT "shipping_rate_translations_rate_fk" FOREIGN KEY ("rate_id","store_id") REFERENCES "skateshop"."shipping_rates"("id","store_id") ON DELETE cascade ON UPDATE no action;