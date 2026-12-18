import { sql } from "drizzle-orm";
import {
  boolean,
  check,
  foreignKey,
  index,
  integer,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

import { id, timestamps } from "./columns.ts";
import { skateshop } from "./pg-schema.ts";
import { stores } from "./stores.ts";

export const buyers = skateshop.table(
  "buyers",
  {
    id: id(),
    storeId: uuid()
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    email: text().notNull(),
    stripeAccountId: text(),
    stripeCustomerId: text(),
    lastSignInAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    unique().on(table.storeId, table.email),
    unique().on(table.id, table.storeId),
    check(
      "buyers_email_lowercase",
      sql`${table.email} = lower(${table.email})`,
    ),
    check(
      "buyers_stripe_customer_account",
      sql`${table.stripeCustomerId} is null or ${table.stripeAccountId} is not null`,
    ),
  ],
);

export const buyerSignInCodes = skateshop.table(
  "buyer_sign_in_codes",
  {
    id: id(),
    storeId: uuid()
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    email: text().notNull(),
    codeHash: text().notNull(),
    attempts: integer().notNull().default(0),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique().on(table.storeId, table.email),
    index().on(table.expiresAt),
    check(
      "buyer_sign_in_codes_email_lowercase",
      sql`${table.email} = lower(${table.email})`,
    ),
    check(
      "buyer_sign_in_codes_attempts_non_negative",
      sql`${table.attempts} >= 0`,
    ),
  ],
);

export const buyerSessions = skateshop.table(
  "buyer_sessions",
  {
    id: id(),
    storeId: uuid().notNull(),
    buyerId: uuid().notNull(),
    tokenHash: text().notNull().unique(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index().on(table.buyerId),
    index().on(table.expiresAt),
    foreignKey({
      name: "buyer_sessions_buyer_fk",
      columns: [table.buyerId, table.storeId],
      foreignColumns: [buyers.id, buyers.storeId],
    }).onDelete("cascade"),
  ],
);

export const buyerAddresses = skateshop.table(
  "buyer_addresses",
  {
    id: id(),
    storeId: uuid().notNull(),
    buyerId: uuid().notNull(),
    name: text().notNull(),
    line1: text().notNull(),
    line2: text(),
    city: text().notNull(),
    state: text(),
    postalCode: text().notNull(),
    country: text().notNull(),
    isDefault: boolean().notNull().default(false),
    ...timestamps,
  },
  (table) => [
    index().on(table.buyerId),
    uniqueIndex("buyer_addresses_one_default")
      .on(table.buyerId)
      .where(sql`${table.isDefault}`),
    foreignKey({
      name: "buyer_addresses_buyer_fk",
      columns: [table.buyerId, table.storeId],
      foreignColumns: [buyers.id, buyers.storeId],
    }).onDelete("cascade"),
    check("buyer_addresses_country_code", sql`${table.country} ~ '^[A-Z]{2}$'`),
  ],
);

export type Buyer = typeof buyers.$inferSelect;
export type BuyerAddress = typeof buyerAddresses.$inferSelect;
