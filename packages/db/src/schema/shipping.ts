import { sql } from "drizzle-orm";
import { check, index, integer, text, unique, uuid } from "drizzle-orm/pg-core";

import { id, timestamps } from "./columns.ts";
import { skateshop } from "./pg-schema.ts";
import { stores } from "./stores.ts";

export const shippingRateKind = skateshop.enum("shipping_rate_kind", [
  "delivery",
  "pickup",
]);

export const shippingRates = skateshop.table(
  "shipping_rates",
  {
    id: id(),
    storeId: uuid()
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    name: text().notNull(),
    amount: integer().notNull(),
    kind: shippingRateKind().notNull().default("delivery"),
    ...timestamps,
  },
  (table) => [
    index().on(table.storeId),
    unique().on(table.id, table.storeId),
    check("shipping_rates_amount_non_negative", sql`${table.amount} >= 0`),
  ],
);

export type ShippingRate = typeof shippingRates.$inferSelect;

export type ShippingRateKind = (typeof shippingRateKind.enumValues)[number];
