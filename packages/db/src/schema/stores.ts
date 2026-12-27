import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  index,
  integer,
  jsonb,
  text,
  timestamp,
  uniqueIndex,
} from "drizzle-orm/pg-core";

import { id, timestamps } from "./columns.ts";
import { skateshop } from "./pg-schema.ts";
import { reservedStoreSlugs } from "./reserved-store-slugs.ts";
import { users } from "./users.ts";

export { reservedStoreSlugs };

export const storeStyle = skateshop.enum("store_style", [
  "plain",
  "workshop",
  "zine",
  "soft",
]);

export const storeColorMode = skateshop.enum("store_color_mode", [
  "system",
  "light",
  "dark",
]);

export const storeBaseColor = skateshop.enum("store_base_color", [
  "neutral",
  "stone",
  "zinc",
  "mauve",
  "olive",
  "mist",
  "taupe",
]);

export const storeAccentStrength = skateshop.enum("store_accent_strength", [
  "subtle",
  "standard",
  "bold",
  "tint",
]);

export const storeCartBehavior = skateshop.enum("store_cart_behavior", [
  "sheet",
  "count",
]);

export const storeHeadingFont = skateshop.enum("store_heading_font", [
  "geist",
  "instrument_serif",
  "geist_mono",
  "archivo",
]);

export const storeBodyFont = skateshop.enum("store_body_font", [
  "geist",
  "newsreader",
  "geist_mono",
]);

const reservedStoreSlugList = sql.raw(
  reservedStoreSlugs.map((slug) => `'${slug}'`).join(", "),
);

export const stores = skateshop.table(
  "stores",
  {
    id: id(),
    slug: text().notNull().unique(),
    name: text().notNull(),
    description: text(),
    ownerId: text()
      .notNull()
      .references(() => users.id),
    defaultLocale: text().notNull().default("en"),
    locales: text()
      .array()
      .notNull()
      .default(sql`'{en}'::text[]`),
    country: text().notNull().default("us"),
    currency: text().notNull().default("usd"),
    stripeAccountId: text(),
    canAcceptPayments: boolean().notNull().default(false),
    isDemo: boolean().notNull().default(false),
    isTaxEnabled: boolean().notNull().default(false),
    taxCode: text(),
    logo: text(),
    logoKey: text(),
    accentColor: text(),
    baseColor: storeBaseColor(),
    style: storeStyle().notNull().default("plain"),
    colorMode: storeColorMode().notNull().default("system"),
    accentStrength: storeAccentStrength(),
    cartBehavior: storeCartBehavior().notNull().default("sheet"),
    headingFont: storeHeadingFont(),
    bodyFont: storeBodyFont(),
    coverImage: text(),
    coverImageKey: text(),
    coverHeadline: jsonb().$type<Record<string, string>>(),
    coverTagline: jsonb().$type<Record<string, string>>(),
    hasAbandonedCartReminders: boolean().notNull().default(false),
    lowStockThreshold: integer(),
    lineQuantityLimit: integer().notNull().default(10),
    hasGiftCards: boolean().notNull().default(false),
    giftCardAmounts: integer()
      .array()
      .notNull()
      .default(sql`'{}'::integer[]`),
    archivedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index().on(table.ownerId),
    index().on(table.stripeAccountId),
    uniqueIndex("stores_stripe_account_id_unique")
      .on(table.stripeAccountId)
      .where(sql`not ${table.isDemo}`),
    check(
      "stores_slug_format",
      sql`${table.slug} ~ '^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$' and ${table.slug} !~ '--' and ${table.slug} not in (${reservedStoreSlugList})`,
    ),
    check(
      "stores_default_locale_enabled",
      sql`${table.defaultLocale} = any(${table.locales})`,
    ),
    check("stores_country_format", sql`${table.country} ~ '^[a-z]{2}$'`),
    check("stores_currency_format", sql`${table.currency} ~ '^[a-z]{3}$'`),
    check("stores_tax_code_format", sql`${table.taxCode} ~ '^txcd_[0-9]{8}$'`),
    check(
      "stores_low_stock_threshold_range",
      sql`${table.lowStockThreshold} between 1 and 10000`,
    ),
    check(
      "stores_line_quantity_limit_range",
      sql`${table.lineQuantityLimit} between 1 and 99`,
    ),
    check(
      "stores_gift_card_amounts_range",
      sql`cardinality(${table.giftCardAmounts}) <= 6 and 0 < all(${table.giftCardAmounts})`,
    ),
    check(
      "stores_accent_color_format",
      sql`${table.accentColor} ~ '^#[0-9A-F]{6}$'`,
    ),
  ],
);

export type Store = typeof stores.$inferSelect;
export type NewStore = typeof stores.$inferInsert;
