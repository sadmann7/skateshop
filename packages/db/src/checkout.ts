import {
  and,
  asc,
  eq,
  exists,
  gt,
  gte,
  inArray,
  isNull,
  not,
  or,
  sql,
  TransactionRollbackError,
} from "drizzle-orm";

import type { Database } from "./index.ts";

import { isStripeAccountShared } from "./discounts.ts";
import {
  discountCodes,
  orderItems,
  orders,
  productImages,
  products,
  productTranslations,
  type ShippingAddress,
  stores,
  variants,
  variantTranslations,
} from "./schema/index.ts";
import { pickVariantName } from "./storefront.ts";

/** Loads what checkout needs from a store: its Stripe account, whether it can take payments, and whether it has codes buyers can enter. */
export async function getCheckoutStore(db: Database, storeId: string) {
  const [store] = await db
    .select({
      id: stores.id,
      country: stores.country,
      currency: stores.currency,
      stripeAccountId: stores.stripeAccountId,
      canAcceptPayments: stores.canAcceptPayments,
      hasDiscountCodes: exists(
        db
          .select({ id: discountCodes.id })
          .from(discountCodes)
          .where(
            and(
              eq(discountCodes.storeId, stores.id),
              eq(discountCodes.stripeAccountId, stores.stripeAccountId),
              not(isStripeAccountShared(db, stores)),
              isNull(discountCodes.deletedAt),
              isNull(discountCodes.endedAt),
              or(
                isNull(discountCodes.expiresAt),
                gt(discountCodes.expiresAt, sql`now()`),
              ),
            ),
          ),
      ).mapWith(Boolean),
      isDemo: stores.isDemo,
      isTaxEnabled: stores.isTaxEnabled,
      taxCode: stores.taxCode,
    })
    .from(stores)
    .where(and(eq(stores.id, storeId), isNull(stores.archivedAt)));
  return store;
}

/** Loads the variants of active products in a store that checkout can sell, named in a locale, the store's default locale, or any saved translation. */
export async function listCheckoutVariants(
  db: Database,
  store: { id: string; defaultLocale: string },
  locale: string,
  variantIds: string[],
) {
  if (variantIds.length === 0) return [];

  const rows = await db
    .select({
      id: variants.id,
      name: variants.name,
      price: variants.price,
      inventory: variants.inventory,
      productId: variants.productId,
      locale: productTranslations.locale,
      productName: productTranslations.name,
      productSlug: productTranslations.slug,
    })
    .from(variants)
    .innerJoin(products, eq(products.id, variants.productId))
    .innerJoin(
      productTranslations,
      eq(productTranslations.productId, variants.productId),
    )
    .where(
      and(
        inArray(variants.id, variantIds),
        eq(variants.storeId, store.id),
        eq(products.status, "active"),
      ),
    )
    .orderBy(asc(productTranslations.locale));

  const variantNames = await db
    .select({
      variantId: variantTranslations.variantId,
      locale: variantTranslations.locale,
      name: variantTranslations.name,
    })
    .from(variantTranslations)
    .where(
      and(
        inArray(variantTranslations.variantId, variantIds),
        eq(variantTranslations.storeId, store.id),
        eq(variantTranslations.locale, locale),
      ),
    );

  const productIds = [...new Set(rows.map((row) => row.productId))];
  const images =
    productIds.length === 0
      ? []
      : await db
          .select({
            productId: productImages.productId,
            url: productImages.url,
            alt: productImages.alt,
          })
          .from(productImages)
          .where(
            and(
              inArray(productImages.productId, productIds),
              eq(productImages.storeId, store.id),
            ),
          )
          .orderBy(asc(productImages.position), asc(productImages.createdAt));

  return variantIds.flatMap((variantId) => {
    const matches = rows.filter((row) => row.id === variantId);
    const row =
      matches.find((candidate) => candidate.locale === locale) ??
      matches.find((candidate) => candidate.locale === store.defaultLocale) ??
      matches[0];
    if (!row) return [];

    return [
      {
        id: row.id,
        productName: row.productName,
        productSlug: row.productSlug,
        variantName: pickVariantName(
          {
            name: row.name,
            translations: variantNames.filter(
              (name) => name.variantId === row.id,
            ),
          },
          locale,
        ),
        price: row.price,
        inventory: row.inventory,
        image:
          images.find((image) => image.productId === row.productId) ?? null,
      },
    ];
  });
}

export type CheckoutVariant = Awaited<
  ReturnType<typeof listCheckoutVariants>
>[number];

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

      // Locking variants in one order keeps concurrent checkouts from deadlocking.
      const byVariant = [...order.items].sort((a, b) =>
        a.variantId < b.variantId ? -1 : a.variantId > b.variantId ? 1 : 0,
      );
      for (const item of byVariant) {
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
    shippingTotal: number;
    shippingRateName: string | null;
    discount: {
      code: string | null;
      discountCodeId: string | null;
      amount: number;
    } | null;
    taxTotal: number;
  },
) {
  const discountCode = payment.discount?.code ?? null;
  const discountCodeId = payment.discount?.discountCodeId ?? null;
  const updated = await db
    .update(orders)
    .set({
      status: "paid",
      email: payment.email,
      total: payment.total,
      stripePaymentIntentId: payment.stripePaymentIntentId,
      shippingAddress: payment.shippingAddress,
      shippingTotal: payment.shippingTotal,
      shippingRateName: payment.shippingRateName,
      discountCode,
      discountTotal: payment.discount?.amount ?? 0,
      taxTotal: payment.taxTotal,
      discountCodeId: discountCode
        ? sql`coalesce((${db
            .select({ id: discountCodes.id })
            .from(discountCodes)
            .where(
              and(
                eq(discountCodes.storeId, orders.storeId),
                eq(discountCodes.stripeAccountId, stripeAccountId),
                discountCodeId
                  ? eq(discountCodes.id, discountCodeId)
                  : sql`false`,
              ),
            )}), (${db
            .select({ id: discountCodes.id })
            .from(discountCodes)
            .where(
              and(
                eq(discountCodes.storeId, orders.storeId),
                eq(discountCodes.stripeAccountId, stripeAccountId),
                eq(discountCodes.code, discountCode.toUpperCase()),
                isNull(discountCodes.deletedAt),
                isNull(discountCodes.endedAt),
              ),
            )}))`
        : null,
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

async function restockOrder(
  tx: Parameters<Parameters<Database["transaction"]>[0]>[0],
  order: { id: string; storeId: string },
) {
  const items = await tx
    .select({
      variantId: orderItems.variantId,
      quantity: orderItems.quantity,
    })
    .from(orderItems)
    .where(eq(orderItems.orderId, order.id))
    .orderBy(asc(orderItems.variantId));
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

    await restockOrder(tx, order);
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

/** Marks a store's paid order shipped, or updates the tracking number of one already shipped. */
export async function markOrderShipped(
  db: Database,
  storeId: string,
  orderId: string,
  trackingNumber: string | null,
) {
  const updated = await db
    .update(orders)
    .set({
      status: "fulfilled",
      trackingNumber,
      shippedAt: sql`coalesce(${orders.shippedAt}, now())`,
    })
    .where(
      and(
        eq(orders.id, orderId),
        eq(orders.storeId, storeId),
        inArray(orders.status, ["paid", "fulfilled"]),
      ),
    )
    .returning({ id: orders.id });
  return updated.length > 0;
}

export type RefundSyncResult = "missing" | "ignored" | "partial" | "refunded";

/** Records what Stripe has refunded on an order's charge, and on a full refund marks it refunded once and puts back the stock it hasn't shipped. */
export async function syncOrderRefund(
  db: Database,
  stripeAccountId: string,
  charge: {
    paymentIntentId: string;
    amount: number;
    amountRefunded: number;
    isFullyRefunded: boolean;
  },
): Promise<RefundSyncResult> {
  return db.transaction(async (tx) => {
    const [order] = await tx
      .select({
        id: orders.id,
        storeId: orders.storeId,
        status: orders.status,
        total: orders.total,
      })
      .from(orders)
      .where(
        and(
          eq(orders.stripeAccountId, stripeAccountId),
          eq(orders.stripePaymentIntentId, charge.paymentIntentId),
        ),
      )
      .for("update");
    if (!order) return "missing";
    if (order.status === "refunded") return "refunded";
    if (!["paid", "fulfilled"].includes(order.status)) return "ignored";

    // The charge can be in another currency than the order, so the refund is kept as a share of the order total.
    const refundedAmount = charge.isFullyRefunded
      ? order.total
      : charge.amount > 0
        ? Math.min(
            order.total,
            Math.round((order.total * charge.amountRefunded) / charge.amount),
          )
        : 0;

    if (!charge.isFullyRefunded) {
      await tx
        .update(orders)
        .set({ refundedAmount })
        .where(eq(orders.id, order.id));
      return "partial";
    }

    await tx
      .update(orders)
      .set({ status: "refunded", refundedAmount, refundedAt: new Date() })
      .where(eq(orders.id, order.id));
    if (order.status === "paid") await restockOrder(tx, order);
    return "refunded";
  });
}

/** Lists the stock a store's still-pending order holds, by variant. */
export async function listPendingHold(
  db: Database,
  storeId: string,
  checkout: { orderId: string; sessionId: string },
) {
  return db
    .select({
      variantId: orderItems.variantId,
      quantity: orderItems.quantity,
    })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(
      and(
        eq(orders.id, checkout.orderId),
        eq(orders.storeId, storeId),
        eq(orders.stripeCheckoutSessionId, checkout.sessionId),
        eq(orders.status, "pending"),
      ),
    );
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
      shippingTotal: true,
      shippingRateName: true,
      discountCode: true,
      discountTotal: true,
      taxTotal: true,
      trackingNumber: true,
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
