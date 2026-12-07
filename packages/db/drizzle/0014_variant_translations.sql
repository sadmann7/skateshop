CREATE TABLE "skateshop"."variant_translations" (
	"variant_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"locale" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "variant_translations_variant_id_locale_pk" PRIMARY KEY("variant_id","locale")
);
--> statement-breakpoint
ALTER TABLE "skateshop"."variant_translations" ADD CONSTRAINT "variant_translations_variant_fk" FOREIGN KEY ("variant_id","store_id") REFERENCES "skateshop"."variants"("id","store_id") ON DELETE cascade ON UPDATE no action;