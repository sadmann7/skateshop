CREATE TABLE "skateshop"."product_option_translations" (
	"option_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"locale" text NOT NULL,
	"name" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_option_translations_option_id_locale_pk" PRIMARY KEY("option_id","locale")
);
--> statement-breakpoint
CREATE TABLE "skateshop"."product_option_value_translations" (
	"value_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"locale" text NOT NULL,
	"value" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_option_value_translations_value_id_locale_pk" PRIMARY KEY("value_id","locale")
);
--> statement-breakpoint
CREATE TABLE "skateshop"."product_option_values" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"option_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"value" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_option_values_id_storeId_unique" UNIQUE("id","store_id")
);
--> statement-breakpoint
CREATE TABLE "skateshop"."product_options" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"product_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	"name" text NOT NULL,
	"position" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "product_options_id_storeId_unique" UNIQUE("id","store_id")
);
--> statement-breakpoint
CREATE TABLE "skateshop"."variant_option_values" (
	"variant_id" uuid NOT NULL,
	"value_id" uuid NOT NULL,
	"store_id" uuid NOT NULL,
	CONSTRAINT "variant_option_values_variant_id_value_id_pk" PRIMARY KEY("variant_id","value_id")
);
--> statement-breakpoint
ALTER TABLE "skateshop"."product_option_translations" ADD CONSTRAINT "product_option_translations_option_fk" FOREIGN KEY ("option_id","store_id") REFERENCES "skateshop"."product_options"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."product_option_value_translations" ADD CONSTRAINT "product_option_value_translations_value_fk" FOREIGN KEY ("value_id","store_id") REFERENCES "skateshop"."product_option_values"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."product_option_values" ADD CONSTRAINT "product_option_values_option_fk" FOREIGN KEY ("option_id","store_id") REFERENCES "skateshop"."product_options"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."product_options" ADD CONSTRAINT "product_options_product_fk" FOREIGN KEY ("product_id","store_id") REFERENCES "skateshop"."products"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."variant_option_values" ADD CONSTRAINT "variant_option_values_variant_fk" FOREIGN KEY ("variant_id","store_id") REFERENCES "skateshop"."variants"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."variant_option_values" ADD CONSTRAINT "variant_option_values_value_fk" FOREIGN KEY ("value_id","store_id") REFERENCES "skateshop"."product_option_values"("id","store_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "product_option_values_option_id_index" ON "skateshop"."product_option_values" USING btree ("option_id");--> statement-breakpoint
CREATE INDEX "product_options_product_id_index" ON "skateshop"."product_options" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "variant_option_values_value_id_index" ON "skateshop"."variant_option_values" USING btree ("value_id");