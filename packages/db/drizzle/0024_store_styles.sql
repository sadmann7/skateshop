CREATE TYPE "skateshop"."store_accent_strength" AS ENUM('subtle', 'standard', 'bold', 'tint');--> statement-breakpoint
CREATE TYPE "skateshop"."store_body_font" AS ENUM('geist', 'newsreader', 'geist_mono');--> statement-breakpoint
CREATE TYPE "skateshop"."store_color_mode" AS ENUM('system', 'light', 'dark');--> statement-breakpoint
CREATE TYPE "skateshop"."store_heading_font" AS ENUM('geist', 'instrument_serif', 'geist_mono', 'archivo');--> statement-breakpoint
CREATE TYPE "skateshop"."store_style" AS ENUM('plain', 'workshop', 'zine', 'soft');--> statement-breakpoint
ALTER TABLE "skateshop"."stores" ADD COLUMN "style" "skateshop"."store_style" DEFAULT 'plain' NOT NULL;--> statement-breakpoint
ALTER TABLE "skateshop"."stores" ADD COLUMN "color_mode" "skateshop"."store_color_mode" DEFAULT 'system' NOT NULL;--> statement-breakpoint
ALTER TABLE "skateshop"."stores" ADD COLUMN "accent_strength" "skateshop"."store_accent_strength";--> statement-breakpoint
ALTER TABLE "skateshop"."stores" ADD COLUMN "heading_font" "skateshop"."store_heading_font";--> statement-breakpoint
ALTER TABLE "skateshop"."stores" ADD COLUMN "body_font" "skateshop"."store_body_font";