CREATE TYPE "skateshop"."store_member_role" AS ENUM('admin', 'staff');--> statement-breakpoint
CREATE TABLE "skateshop"."store_invites" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"store_id" uuid NOT NULL,
	"email" text NOT NULL,
	"role" "skateshop"."store_member_role" NOT NULL,
	"token_hash" text NOT NULL,
	"invited_by" text,
	"expires_at" timestamp with time zone NOT NULL,
	"accepted_at" timestamp with time zone,
	"accepted_by" text,
	"revoked_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "store_invites_tokenHash_unique" UNIQUE("token_hash"),
	CONSTRAINT "store_invites_email_format" CHECK ("skateshop"."store_invites"."email" = lower("skateshop"."store_invites"."email") and length("skateshop"."store_invites"."email") between 3 and 254)
);
--> statement-breakpoint
CREATE TABLE "skateshop"."store_members" (
	"store_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"role" "skateshop"."store_member_role" NOT NULL,
	"invited_by" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "store_members_store_id_user_id_pk" PRIMARY KEY("store_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "skateshop"."store_invites" ADD CONSTRAINT "store_invites_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "skateshop"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."store_invites" ADD CONSTRAINT "store_invites_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "skateshop"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."store_invites" ADD CONSTRAINT "store_invites_accepted_by_users_id_fk" FOREIGN KEY ("accepted_by") REFERENCES "skateshop"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."store_members" ADD CONSTRAINT "store_members_store_id_stores_id_fk" FOREIGN KEY ("store_id") REFERENCES "skateshop"."stores"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."store_members" ADD CONSTRAINT "store_members_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "skateshop"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skateshop"."store_members" ADD CONSTRAINT "store_members_invited_by_users_id_fk" FOREIGN KEY ("invited_by") REFERENCES "skateshop"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "store_invites_open_email_unique" ON "skateshop"."store_invites" USING btree ("store_id","email") WHERE "skateshop"."store_invites"."accepted_at" is null and "skateshop"."store_invites"."revoked_at" is null;--> statement-breakpoint
CREATE INDEX "store_members_user_id_index" ON "skateshop"."store_members" USING btree ("user_id");