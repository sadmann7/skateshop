import { sql } from "drizzle-orm";
import {
  check,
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

export const discountKind = skateshop.enum("discount_kind", [
  "percent",
  "amount",
]);

export const discountCodes = skateshop.table(
  "discount_codes",
  {
    id: id(),
    storeId: uuid()
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    code: text().notNull(),
    kind: discountKind().notNull(),
    percentOff: integer(),
    amountOff: integer(),
    currency: text().notNull(),
    minimumAmount: integer(),
    maxRedemptions: integer(),
    expiresAt: timestamp({ withTimezone: true }),
    endedAt: timestamp({ withTimezone: true }),
    deletedAt: timestamp({ withTimezone: true }),
    stripeAccountId: text().notNull(),
    stripeCouponId: text().notNull(),
    stripePromotionCodeId: text().notNull().unique(),
    ...timestamps,
  },
  (table) => [
    index().on(table.storeId),
    unique().on(table.id, table.storeId),
    uniqueIndex("discount_codes_store_code_live")
      .on(table.storeId, table.code)
      .where(sql`${table.deletedAt} is null`),
    check(
      "discount_codes_code_format",
      sql`${table.code} ~ '^[A-Z0-9_-]{3,32}$'`,
    ),
    check(
      "discount_codes_value",
      sql`(${table.kind} = 'percent' and ${table.percentOff} between 1 and 100 and ${table.amountOff} is null) or (${table.kind} = 'amount' and ${table.amountOff} > 0 and ${table.percentOff} is null)`,
    ),
    check(
      "discount_codes_limits_positive",
      sql`${table.minimumAmount} > 0 and ${table.maxRedemptions} > 0`,
    ),
    check(
      "discount_codes_currency_format",
      sql`${table.currency} ~ '^[a-z]{3}$'`,
    ),
  ],
);

export type DiscountCode = typeof discountCodes.$inferSelect;
export type DiscountKind = (typeof discountKind.enumValues)[number];
