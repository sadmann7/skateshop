import { sql } from "drizzle-orm";
import { boolean, check, index, text, timestamp } from "drizzle-orm/pg-core";

import { id, timestamps } from "./columns.ts";
import { skateshop } from "./pg-schema.ts";
import { users } from "./users.ts";

export const reservedStoreSlugs = [
  "accounts",
  "admin",
  "api",
  "app",
  "assets",
  "auth",
  "blog",
  "cdn",
  "clerk",
  "clkmail",
  "dashboard",
  "docs",
  "help",
  "mail",
  "new",
  "preview",
  "shop",
  "static",
  "status",
  "store",
  "support",
  "www",
];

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
    stripeAccountId: text().unique(),
    canAcceptPayments: boolean().notNull().default(false),
    archivedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index().on(table.ownerId),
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
  ],
);

export type Store = typeof stores.$inferSelect;
export type NewStore = typeof stores.$inferInsert;
