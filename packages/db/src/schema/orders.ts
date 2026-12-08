import { sql } from "drizzle-orm";
import {
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

import { id, timestamps } from "./columns.ts";
import { discountCodes } from "./discounts.ts";
import { skateshop } from "./pg-schema.ts";
import { variants } from "./products.ts";
import { stores } from "./stores.ts";

export const orderStatus = skateshop.enum("order_status", [
  "pending",
  "paid",
  "fulfilled",
  "canceled",
  "refunded",
]);

export interface ShippingAddress {
  name: string;
  line1: string;
  line2?: string;
  city: string;
  state?: string;
  postalCode: string;
  country: string;
}

export const orders = skateshop.table(
  "orders",
  {
    id: id(),
    storeId: uuid()
      .notNull()
      .references(() => stores.id, { onDelete: "restrict" }),
    status: orderStatus().notNull().default("pending"),
    email: text(),
    locale: text().notNull(),
    currency: text().notNull(),
    subtotal: integer().notNull(),
    applicationFee: integer().notNull().default(0),
    total: integer().notNull(),
    stripeAccountId: text().notNull(),
    stripeCheckoutSessionId: text().notNull().unique(),
    stripePaymentIntentId: text().unique(),
    shippingAddress: jsonb().$type<ShippingAddress>(),
    shippingTotal: integer().notNull().default(0),
    shippingRateName: text(),
    discountCodeId: uuid(),
    discountCode: text(),
    discountTotal: integer().notNull().default(0),
    taxTotal: integer().notNull().default(0),
    trackingNumber: text(),
    refundedAmount: integer().notNull().default(0),
    paidAt: timestamp({ withTimezone: true }),
    shippedAt: timestamp({ withTimezone: true }),
    refundedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index().on(table.storeId),
    index().on(table.email),
    unique().on(table.id, table.storeId),
    check(
      "orders_amounts_non_negative",
      sql`${table.subtotal} >= 0 and ${table.applicationFee} >= 0 and ${table.total} >= 0`,
    ),
    check(
      "orders_shipping_refund_non_negative",
      sql`${table.shippingTotal} >= 0 and ${table.refundedAmount} >= 0`,
    ),
    check("orders_discount_non_negative", sql`${table.discountTotal} >= 0`),
    check("orders_tax_non_negative", sql`${table.taxTotal} >= 0`),
    foreignKey({
      name: "orders_discount_code_fk",
      columns: [table.discountCodeId, table.storeId],
      foreignColumns: [discountCodes.id, discountCodes.storeId],
    }),
  ],
);

export const orderItems = skateshop.table(
  "order_items",
  {
    id: id(),
    orderId: uuid().notNull(),
    storeId: uuid().notNull(),
    variantId: uuid(),
    productName: text().notNull(),
    variantName: text().notNull(),
    unitPrice: integer().notNull(),
    quantity: integer().notNull(),
  },
  (table) => [
    index().on(table.orderId),
    index().on(table.variantId),
    foreignKey({
      name: "order_items_order_fk",
      columns: [table.orderId, table.storeId],
      foreignColumns: [orders.id, orders.storeId],
    }).onDelete("cascade"),
    foreignKey({
      name: "order_items_variant_fk",
      columns: [table.variantId, table.storeId],
      foreignColumns: [variants.id, variants.storeId],
    }),
    check("order_items_unit_price_non_negative", sql`${table.unitPrice} >= 0`),
    check("order_items_quantity_positive", sql`${table.quantity} > 0`),
  ],
);

export type Order = typeof orders.$inferSelect;
export type OrderItem = typeof orderItems.$inferSelect;
