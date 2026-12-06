import {
  and,
  asc,
  eq,
  gte,
  isNull,
  sql,
  TransactionRollbackError,
} from "drizzle-orm";

import type { Database } from "./index.ts";

import {
  orderItems,
  orders,
  products,
  productTranslations,
  type ShippingAddress,
  stores,
  variants,
} from "./schema/index.ts";

/** Loads what checkout needs from a store: its Stripe account and whether it can take payments. */
export async function getCheckoutStore(db: Database, storeId: string) {
  const [store] = await db
    .select({
      id: stores.id,
      country: stores.country,
      currency: stores.currency,
      stripeAccountId: stores.stripeAccountId,
      canAcceptPayments: stores.canAcceptPayments,
    })
    .from(stores)
    .where(and(eq(stores.id, storeId), isNull(stores.archivedAt)));
  return store;
}

/** Loads a variant of an active product in a store, named in a locale, the store's default locale, or any saved translation. */
export async function getCheckoutVariant(
  db: Database,
  store: { id: string; defaultLocale: string },
  locale: string,
  variantId: string,
) {
  const rows = await db
    .select({
      id: variants.id,
      name: variants.name,
      price: variants.price,
      inventory: variants.inventory,
      locale: productTranslations.locale,
      productName: productTranslations.name,
    })
    .from(variants)
    .innerJoin(products, eq(products.id, variants.productId))
    .innerJoin(
      productTranslations,
      eq(productTranslations.productId, variants.productId),
    )
    .where(
      and(
        eq(variants.id, variantId),
        eq(variants.storeId, store.id),
        eq(products.status, "active"),
      ),
    )
    .orderBy(asc(productTranslations.locale));

  const row =
    rows.find((candidate) => candidate.locale === locale) ??
    rows.find((candidate) => candidate.locale === store.defaultLocale) ??
    rows[0];
  if (!row) return undefined;

  return {
    id: row.id,
    productName: row.productName,
    variantName: row.name,
    price: row.price,
    inventory: row.inventory,
  };
}

export interface CheckoutItem {
  variantId: string;
  productName: string;
  variantName: string;
  unitPrice: number;
  quantity: number;
}

/** Holds stock for each item and records a pending order, or returns false and holds nothing when an item is short or the store is archived. */
export async function reserveOrder(
  db: Database,
  order: {
    id: string;
    storeId: string;
    stripeAccountId: string;
    stripeCheckoutSessionId: string;
    locale: string;
    currency: string;
    items: CheckoutItem[];
  },
) {
  const subtotal = order.items.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0,
  );

  return db
    .transaction(async (tx) => {
      const [store] = await tx
        .select({ id: stores.id })
        .from(stores)
        .where(and(eq(stores.id, order.storeId), isNull(stores.archivedAt)))
        .for("share");
      if (!store) tx.rollback();

      for (const item of order.items) {
        const held = await tx
          .update(variants)
          .set({ inventory: sql`${variants.inventory} - ${item.quantity}` })
          .where(
            and(
              eq(variants.id, item.variantId),
              eq(variants.storeId, order.storeId),
              gte(variants.inventory, item.quantity),
            ),
          )
          .returning({ id: variants.id });
        if (held.length === 0) tx.rollback();
      }

      await tx.insert(orders).values({
        id: order.id,
        storeId: order.storeId,
        stripeAccountId: order.stripeAccountId,
        stripeCheckoutSessionId: order.stripeCheckoutSessionId,
        locale: order.locale,
        currency: order.currency,
        subtotal,
        total: subtotal,
      });
      await tx.insert(orderItems).values(
        order.items.map((item) => ({
          ...item,
          orderId: order.id,
          storeId: order.storeId,
        })),
      );
      return true;
    })
    .catch((error: unknown) => {
      if (error instanceof TransactionRollbackError) return false;
      throw error;
    });
}

function orderForAccount(stripeAccountId: string, sessionId: string) {
  return and(
    eq(orders.stripeCheckoutSessionId, sessionId),
    eq(orders.stripeAccountId, stripeAccountId),
  );
}

/** Marks a pending order paid once, and only for the account its checkout session was created on. */
export async function markOrderPaid(
  db: Database,
  stripeAccountId: string,
  payment: {
    sessionId: string;
    email: string | null;
    total: number;
    stripePaymentIntentId: string | null;
    shippingAddress: ShippingAddress | null;
  },
) {
  const updated = await db
    .update(orders)
    .set({
      status: "paid",
      email: payment.email,
      total: payment.total,
      stripePaymentIntentId: payment.stripePaymentIntentId,
      shippingAddress: payment.shippingAddress,
      paidAt: new Date(),
    })
    .where(
      and(
        orderForAccount(stripeAccountId, payment.sessionId),
        eq(orders.status, "pending"),
      ),
    )
    .returning({ id: orders.id });
  return updated.length > 0;
}

/** Cancels a pending order once and puts its stock back, only for the account its checkout session was created on. */
export async function cancelOrder(
  db: Database,
  stripeAccountId: string,
  sessionId: string,
) {
  return db.transaction(async (tx) => {
    const [order] = await tx
      .update(orders)
      .set({ status: "canceled" })
      .where(
        and(
          orderForAccount(stripeAccountId, sessionId),
          eq(orders.status, "pending"),
        ),
      )
      .returning({ id: orders.id, storeId: orders.storeId });
    if (!order) return false;

    const items = await tx
      .select({
        variantId: orderItems.variantId,
        quantity: orderItems.quantity,
      })
      .from(orderItems)
      .where(eq(orderItems.orderId, order.id));
    for (const item of items) {
      if (!item.variantId) continue;
      await tx
        .update(variants)
        .set({ inventory: sql`${variants.inventory} + ${item.quantity}` })
        .where(
          and(
            eq(variants.id, item.variantId),
            eq(variants.storeId, order.storeId),
          ),
        );
    }
    return true;
  });
}

/** Lists the checkout sessions of a store's pending orders with the account each was created on. */
export async function listPendingCheckouts(db: Database, storeId: string) {
  return db
    .select({
      stripeAccountId: orders.stripeAccountId,
      sessionId: orders.stripeCheckoutSessionId,
    })
    .from(orders)
    .where(and(eq(orders.storeId, storeId), eq(orders.status, "pending")));
}

/** Loads a store's order by its checkout session, with its items. */
export async function getOrderBySession(
  db: Database,
  storeId: string,
  sessionId: string,
) {
  const order = await db.query.orders.findFirst({
    columns: {
      id: true,
      status: true,
      stripeAccountId: true,
      email: true,
      currency: true,
      total: true,
    },
    where: and(
      eq(orders.storeId, storeId),
      eq(orders.stripeCheckoutSessionId, sessionId),
    ),
  });
  if (!order) return undefined;

  const items = await db
    .select({
      productName: orderItems.productName,
      variantName: orderItems.variantName,
      unitPrice: orderItems.unitPrice,
      quantity: orderItems.quantity,
    })
    .from(orderItems)
    .where(eq(orderItems.orderId, order.id))
    .orderBy(asc(orderItems.productName));

  return { ...order, items };
}
