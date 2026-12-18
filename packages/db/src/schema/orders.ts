import { sql } from "drizzle-orm";
import {
  boolean,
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
import { users } from "./users.ts";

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
    cartEmail: text(),
    cartReminderConsentAt: timestamp({ withTimezone: true }),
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
    giftCardTotal: integer().notNull().default(0),
    stripeTaxCalculationId: text(),
    stripeTaxTransactionId: text(),
    taxReversedAmount: integer().notNull().default(0),
    trackingNumber: text(),
    refundedAmount: integer().notNull().default(0),
    paidAt: timestamp({ withTimezone: true }),
    shippedAt: timestamp({ withTimezone: true }),
    refundedAt: timestamp({ withTimezone: true }),
    canceledAt: timestamp({ withTimezone: true }),
    statusToken: text()
      .notNull()
      .unique()
      .default(
        sql`replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')`,
      ),
    ...timestamps,
  },
  (table) => [
    index().on(table.storeId),
    index().on(table.email),
    index("orders_store_id_lower_email_index").on(
      table.storeId,
      sql`lower(${table.email})`,
    ),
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
    check("orders_gift_card_non_negative", sql`${table.giftCardTotal} >= 0`),
    check(
      "orders_tax_reversed_non_negative",
      sql`${table.taxReversedAmount} >= 0`,
    ),
    check(
      "orders_cart_reminder_consent_email",
      sql`${table.cartReminderConsentAt} is null or ${table.cartEmail} is not null`,
    ),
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
    refundedQuantity: integer().notNull().default(0),
    restockedQuantity: integer().notNull().default(0),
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
    check(
      "order_items_refunded_quantity_range",
      sql`${table.refundedQuantity} between 0 and ${table.quantity} and ${table.restockedQuantity} between 0 and ${table.quantity}`,
    ),
  ],
);

export const orderRefundSource = skateshop.enum("order_refund_source", [
  "dashboard",
  "stripe",
]);

export const orderRefundStatus = skateshop.enum("order_refund_status", [
  "pending",
  "succeeded",
  "failed",
]);

export interface OrderRefundItem {
  orderItemId: string;
  quantity: number;
}

export const orderRefunds = skateshop.table(
  "order_refunds",
  {
    id: id(),
    orderId: uuid().notNull(),
    storeId: uuid().notNull(),
    source: orderRefundSource().notNull(),
    status: orderRefundStatus().notNull().default("pending"),
    stripeRefundId: text().unique(),
    amount: integer().notNull(),
    reason: text(),
    items: jsonb().$type<OrderRefundItem[]>().notNull().default([]),
    restock: boolean().notNull().default(false),
    cancel: boolean().notNull().default(false),
    createdBy: text(),
    appliedAt: timestamp({ withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index().on(table.orderId),
    foreignKey({
      name: "order_refunds_order_fk",
      columns: [table.orderId, table.storeId],
      foreignColumns: [orders.id, orders.storeId],
    }).onDelete("cascade"),
    check("order_refunds_amount_non_negative", sql`${table.amount} >= 0`),
  ],
);

export const orderEmailKind = skateshop.enum("order_email_kind", [
  "new_order",
  "order_confirmation",
  "order_shipped",
  "order_refunded",
  "abandoned_cart",
  "low_stock",
  "gift_card",
]);

export const orderEmails = skateshop.table(
  "order_emails",
  {
    id: id(),
    orderId: uuid().notNull(),
    storeId: uuid().notNull(),
    kind: orderEmailKind().notNull(),
    key: text().notNull(),
    amount: integer(),
    refundedTotal: integer(),
    claimedAt: timestamp({ withTimezone: true }),
    sentAt: timestamp({ withTimezone: true }),
    skippedAt: timestamp({ withTimezone: true }),
    failedAt: timestamp({ withTimezone: true }),
    error: text(),
    ...timestamps,
  },
  (table) => [
    unique().on(table.orderId, table.key),
    foreignKey({
      name: "order_emails_order_fk",
      columns: [table.orderId, table.storeId],
      foreignColumns: [orders.id, orders.storeId],
    }).onDelete("cascade"),
    check(
      "order_emails_amount_non_negative",
      sql`coalesce(${table.amount}, 0) >= 0 and coalesce(${table.refundedTotal}, 0) >= 0`,
    ),
  ],
);

export const cartReminderOptOuts = skateshop.table(
  "cart_reminder_opt_outs",
  {
    id: id(),
    storeId: uuid()
      .notNull()
      .references(() => stores.id, { onDelete: "cascade" }),
    email: text().notNull(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    unique().on(table.storeId, table.email),
    check(
      "cart_reminder_opt_outs_email_lowercase",
      sql`${table.email} = lower(${table.email})`,
    ),
  ],
);

export const orderEventKind = skateshop.enum("order_event_kind", [
  "placed",
  "paid",
  "expired",
  "shipped",
  "tracking_updated",
  "note",
]);

export const orderEventActor = skateshop.enum("order_event_actor", [
  "buyer",
  "stripe",
  "owner",
]);

export const orderEvents = skateshop.table(
  "order_events",
  {
    id: id(),
    orderId: uuid().notNull(),
    storeId: uuid().notNull(),
    kind: orderEventKind().notNull(),
    actor: orderEventActor().notNull(),
    userId: text().references(() => users.id, { onDelete: "restrict" }),
    body: text(),
    createdAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index().on(table.orderId, table.createdAt),
    foreignKey({
      name: "order_events_order_fk",
      columns: [table.orderId, table.storeId],
      foreignColumns: [orders.id, orders.storeId],
    }).onDelete("cascade"),
    check(
      "order_events_note_body",
      sql`${table.kind} <> 'note' or length(${table.body}) between 1 and 2000`,
    ),
  ],
);

export type Order = typeof orders.$inferSelect;
export type OrderItem = typeof orderItems.$inferSelect;
export type OrderEmail = typeof orderEmails.$inferSelect;
export type OrderRefund = typeof orderRefunds.$inferSelect;
export type OrderEvent = typeof orderEvents.$inferSelect;
export type OrderEmailKind = OrderEmail["kind"];
