import {
  and,
  asc,
  eq,
  exists,
  gt,
  gte,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
  TransactionRollbackError,
} from "drizzle-orm";

import type { Database } from "./index.ts";

import {
  activateOrderGiftCards,
  holdGiftCard,
  returnOrderGiftCards,
  settleOrderGiftCards,
  voidRefundedGiftCards,
} from "./gift-cards.ts";
import { queueOrderEmails, queueRefundEmail } from "./order-emails.ts";
import { orderGiftCardLast4 } from "./orders.ts";
import {
  applyStripeRefunds,
  restockOrderItems,
  type StripeRefund,
} from "./refunds.ts";
import {
  discountCodes,
  giftCards,
  orderEvents,
  orderItems,
  orderRefunds,
  orders,
  productImages,
  products,
  productTranslations,
  type ShippingAddress,
  stores,
  variants,
  variantTranslations,
} from "./schema/index.ts";
import { hasOptedOutOfCartReminders, unsoldStock } from "./store-alerts.ts";
import { pickVariantName } from "./storefront.ts";
import { queueWebhookEvent } from "./webhooks.ts";

/** Loads what checkout needs from a store: its Stripe account, whether it can take payments, and whether it has codes buyers can enter. */
export async function getCheckoutStore(db: Database, storeId: string) {
  const [store] = await db
    .select({
      id: stores.id,
      country: stores.country,
      currency: stores.currency,
      stripeAccountId: stores.stripeAccountId,
      canAcceptPayments: stores.canAcceptPayments,
      hasAbandonedCartReminders: stores.hasAbandonedCartReminders,
      lineQuantityLimit: stores.lineQuantityLimit,
      hasDiscountCodes: exists(
        db
          .select({ id: discountCodes.id })
          .from(discountCodes)
          .where(
            and(
              eq(discountCodes.storeId, stores.id),
              eq(discountCodes.stripeAccountId, stores.stripeAccountId),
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
      hasGiftCards: stores.hasGiftCards,
      giftCardAmounts: stores.giftCardAmounts,
      hasGiftCardCodes: sql<boolean>`${stores.hasGiftCards} or ${exists(
        db
          .select({ id: giftCards.id })
          .from(giftCards)
          .where(
            and(
              eq(giftCards.storeId, stores.id),
              isNotNull(giftCards.activatedAt),
              isNull(giftCards.disabledAt),
              gt(giftCards.balance, 0),
            ),
          ),
      )}`.mapWith(Boolean),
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

/** Holds stock for each item and any gift card amount, and records a pending order, or returns false and holds nothing when an item is short, over the store's limit per item, the gift card no longer has the amount, or the store is archived. */
/** Tax worked out before checkout on an order's full item prices, so a gift card pays toward it instead of lowering it. */
export interface OrderTaxCalculation {
  calculationId: string;
  amount: number;
  itemsAmount: number;
  isAdded: boolean;
}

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
    cartEmail?: string | null;
    cartReminderConsentAt?: Date | null;
    giftCard?: { id: string; amount: number } | null;
    shippingAddress?: ShippingAddress | null;
    tax?: OrderTaxCalculation | null;
  },
) {
  const giftCardTotal = order.giftCard?.amount ?? 0;
  const subtotal = order.items.reduce(
    (sum, item) => sum + item.unitPrice * item.quantity,
    0,
  );
  const addedTax = order.tax?.isAdded ? order.tax.amount : 0;
  const giftCardLimit =
    subtotal + (order.tax?.isAdded ? order.tax.itemsAmount : 0);

  return db
    .transaction(async (tx) => {
      const [store] = await tx
        .select({ lineQuantityLimit: stores.lineQuantityLimit })
        .from(stores)
        .where(and(eq(stores.id, order.storeId), isNull(stores.archivedAt)))
        .for("share");
      if (!store) return tx.rollback();

      const quantities = new Map<string, number>();
      for (const item of order.items) {
        const quantity = (quantities.get(item.variantId) ?? 0) + item.quantity;
        if (quantity > store.lineQuantityLimit) tx.rollback();
        quantities.set(item.variantId, quantity);
      }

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
        total: Math.max(subtotal + addedTax - giftCardTotal, 0),
        giftCardTotal,
        shippingAddress: order.shippingAddress ?? null,
        taxTotal: order.tax?.amount ?? 0,
        stripeTaxCalculationId: order.tax?.calculationId ?? null,
        cartEmail: order.cartEmail ?? null,
        cartReminderConsentAt: order.cartEmail
          ? (order.cartReminderConsentAt ?? null)
          : null,
      });
      await tx.insert(orderItems).values(
        order.items.map((item) => ({
          ...item,
          orderId: order.id,
          storeId: order.storeId,
        })),
      );
      if (
        order.giftCard &&
        (giftCardTotal > giftCardLimit ||
          !(await holdGiftCard(tx, {
            giftCardId: order.giftCard.id,
            storeId: order.storeId,
            orderId: order.id,
            currency: order.currency,
            amount: giftCardTotal,
          })))
      ) {
        tx.rollback();
      }
      await tx.insert(orderEvents).values({
        orderId: order.id,
        storeId: order.storeId,
        kind: "placed",
        actor: "buyer",
      });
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

/** Marks a pending order paid once, and only for the account its checkout session was created on, queueing the owner's and buyer's emails. */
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
  return db.transaction(async (tx) => {
    const [order] = await tx
      .update(orders)
      .set({
        status: "paid",
        email: payment.email,
        total: payment.total,
        stripePaymentIntentId: payment.stripePaymentIntentId,
        ...(payment.shippingAddress
          ? { shippingAddress: payment.shippingAddress }
          : {}),
        shippingTotal: payment.shippingTotal,
        shippingRateName: payment.shippingRateName,
        discountCode,
        discountTotal: payment.discount?.amount ?? 0,
        taxTotal: sql`case when ${orders.stripeTaxCalculationId} is null then ${payment.taxTotal} else ${orders.taxTotal} end`,
        discountCodeId: discountCode
          ? sql`coalesce((${tx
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
              )}), (${tx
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
      .returning({ id: orders.id, storeId: orders.storeId });
    if (!order) return false;

    const discountAmount = payment.discount?.amount ?? 0;
    const giftCardTotal = await settleOrderGiftCards(tx, order, discountAmount);
    await tx
      .update(orders)
      .set({ giftCardTotal, discountTotal: discountAmount - giftCardTotal })
      .where(eq(orders.id, order.id));

    await tx.insert(orderEvents).values({
      orderId: order.id,
      storeId: order.storeId,
      kind: "paid",
      actor: "stripe",
    });
    await activateOrderGiftCards(tx, order);
    await queueOrderEmails(tx, order, [
      { kind: "new_order", key: "new_order" },
      { kind: "order_confirmation", key: "order_confirmation" },
      ...((await hasCrossedLowStock(tx, order))
        ? [{ kind: "low_stock" as const, key: "low_stock" }]
        : []),
    ]);
    await queueWebhookEvent(tx, order.storeId, "order.paid", {
      object: "order",
      id: order.id,
      status: "paid",
    });
    return true;
  });
}

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

// A sale crosses the owner's level when unsold stock is under it now and adding the sale back reaches it.
async function hasCrossedLowStock(
  tx: Transaction,
  order: { id: string; storeId: string },
) {
  const [row] = await tx
    .select({ id: orderItems.id })
    .from(orderItems)
    .innerJoin(
      variants,
      and(
        eq(variants.id, orderItems.variantId),
        eq(variants.storeId, orderItems.storeId),
      ),
    )
    .innerJoin(stores, eq(stores.id, orderItems.storeId))
    .where(
      and(
        eq(orderItems.orderId, order.id),
        eq(orderItems.storeId, order.storeId),
        sql`${unsoldStock(tx, order.id)} < ${stores.lowStockThreshold}`,
        sql`${unsoldStock(tx, order.id)} + ${orderItems.quantity} >= ${stores.lowStockThreshold}`,
      ),
    )
    .limit(1);
  return Boolean(row);
}

async function shouldRemindAbandonedCart(
  tx: Transaction,
  order: { id: string; storeId: string; createdAt: Date },
  email: string,
) {
  const [store] = await tx
    .select({ isOn: stores.hasAbandonedCartReminders })
    .from(stores)
    .where(and(eq(stores.id, order.storeId), isNull(stores.archivedAt)));
  if (!store?.isOn) return false;
  if (await hasOptedOutOfCartReminders(tx, order.storeId, email)) return false;

  const [paidSince] = await tx
    .select({ id: orders.id })
    .from(orders)
    .where(
      and(
        eq(orders.storeId, order.storeId),
        sql`lower(${orders.email}) = lower(${email})`,
        gt(orders.paidAt, order.createdAt),
      ),
    )
    .limit(1);
  return !paidSince;
}

async function restockOrder(
  tx: Parameters<Parameters<Database["transaction"]>[0]>[0],
  order: { id: string; storeId: string },
) {
  const items = await tx
    .select({ id: orderItems.id, quantity: orderItems.quantity })
    .from(orderItems)
    .where(eq(orderItems.orderId, order.id));
  await restockOrderItems(
    tx,
    order,
    new Map(items.map((item) => [item.id, item.quantity])),
  );
}

/** Cancels a pending order once and puts its stock back, only for the account its checkout session was created on. With `canRemind`, for a session that ran out on its own, it also queues one reminder when the buyer asked for it on the cart page and the store has them on. */
export async function cancelOrder(
  db: Database,
  stripeAccountId: string,
  sessionId: string,
  { canRemind = false }: { canRemind?: boolean } = {},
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
      .returning({
        id: orders.id,
        storeId: orders.storeId,
        createdAt: orders.createdAt,
        cartEmail: orders.cartEmail,
        cartReminderConsentAt: orders.cartReminderConsentAt,
      });
    if (!order) return false;

    await tx.insert(orderEvents).values({
      orderId: order.id,
      storeId: order.storeId,
      kind: "expired",
      actor: "stripe",
    });
    await restockOrder(tx, order);
    await returnOrderGiftCards(tx, order, "released");
    const abandonedBy =
      canRemind && order.cartReminderConsentAt ? order.cartEmail : null;
    if (
      abandonedBy &&
      (await shouldRemindAbandonedCart(tx, order, abandonedBy))
    ) {
      await tx
        .update(orders)
        .set({ email: abandonedBy })
        .where(and(eq(orders.id, order.id), eq(orders.storeId, order.storeId)));
      await queueOrderEmails(tx, order, [
        { kind: "abandoned_cart", key: "abandoned_cart" },
      ]);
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

/** Marks a store's paid order shipped, queueing the buyer's email the first time, or updates the tracking number of one already shipped unless `onlyUnshipped` is set, recording who did it on the order's timeline. */
export async function markOrderShipped(
  db: Database,
  storeId: string,
  orderId: string,
  trackingNumber: string | null,
  userId: string,
  { onlyUnshipped = false }: { onlyUnshipped?: boolean } = {},
) {
  return db.transaction(async (tx) => {
    const [order] = await tx
      .select({
        shippedAt: orders.shippedAt,
        trackingNumber: orders.trackingNumber,
      })
      .from(orders)
      .where(
        and(
          eq(orders.id, orderId),
          eq(orders.storeId, storeId),
          inArray(
            orders.status,
            onlyUnshipped ? ["paid"] : ["paid", "fulfilled"],
          ),
          onlyUnshipped ? isNull(orders.shippedAt) : undefined,
        ),
      )
      .for("update");
    if (!order) return false;

    await tx
      .update(orders)
      .set({
        status: "fulfilled",
        trackingNumber,
        shippedAt: order.shippedAt ?? sql`now()`,
      })
      .where(eq(orders.id, orderId));
    if (!order.shippedAt || order.trackingNumber !== trackingNumber) {
      await tx.insert(orderEvents).values({
        orderId,
        storeId,
        kind: order.shippedAt ? "tracking_updated" : "shipped",
        actor: "owner",
        userId,
        body: trackingNumber,
      });
    }
    if (!order.shippedAt) {
      await queueOrderEmails(tx, { id: orderId, storeId }, [
        { kind: "order_shipped", key: "order_shipped" },
      ]);
      await queueWebhookEvent(tx, storeId, "order.shipped", {
        object: "order",
        id: orderId,
        status: "fulfilled",
        tracking_number: trackingNumber,
      });
    }
    return true;
  });
}

export type RefundSyncResult =
  | "missing"
  | "ignored"
  | "partial"
  | "refunded"
  | "canceled";

/** Records what Stripe has refunded on an order's charge: each refund once with the items and restock a dashboard refund asked for, the buyer's email when the refunded amount grows, and on a full refund the order refunded or canceled with unshipped stock Stripe refunded put back. */
export async function syncOrderRefund(
  db: Database,
  stripeAccountId: string,
  charge: {
    paymentIntentId: string;
    amount: number;
    amountRefunded: number;
    isFullyRefunded: boolean;
    refunds: StripeRefund[];
  },
): Promise<RefundSyncResult> {
  return db.transaction(async (tx) => {
    const [order] = await tx
      .select({
        id: orders.id,
        storeId: orders.storeId,
        status: orders.status,
        total: orders.total,
        refundedAmount: orders.refundedAmount,
        paidAt: orders.paidAt,
        shippedAt: orders.shippedAt,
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
    if (!order.paidAt || order.status === "pending") return "ignored";

    const { isCancel } = await applyStripeRefunds(
      tx,
      order,
      charge,
      charge.refunds,
    );
    if (order.status === "refunded" || order.status === "canceled") {
      return order.status;
    }

    // Stripe counts a refund still in flight as refunded; it only counts here once it succeeds.
    const inFlight = charge.refunds
      .filter(
        (refund) =>
          refund.status === "pending" || refund.status === "requires_action",
      )
      .reduce((sum, refund) => sum + refund.amount, 0);
    const isFullyRefunded = charge.isFullyRefunded && inFlight === 0;
    // The charge can be in another currency than the order, so the refund is kept as a share of the order total.
    const snapshotAmount = isFullyRefunded
      ? order.total
      : charge.amount > 0
        ? Math.min(
            order.total,
            Math.round(
              (order.total * (charge.amountRefunded - inFlight)) /
                charge.amount,
            ),
          )
        : 0;

    // The charge can be older than the refund list or a sync that already committed.
    const refundedAmount = Math.max(order.refundedAmount, snapshotAmount);
    await voidRefundedGiftCards(tx, order, refundedAmount);
    if (refundedAmount > order.refundedAmount) {
      await queueRefundEmail(tx, order, {
        amount: refundedAmount - order.refundedAmount,
        refundedTotal: refundedAmount,
      });
      await queueWebhookEvent(tx, order.storeId, "order.refunded", {
        object: "order",
        id: order.id,
        amount: refundedAmount - order.refundedAmount,
        refunded_amount: refundedAmount,
      });
    }

    if (!isFullyRefunded) {
      await tx
        .update(orders)
        .set({ refundedAmount })
        .where(eq(orders.id, order.id));
      return "partial";
    }

    const items = await tx
      .select({
        id: orderItems.id,
        quantity: orderItems.quantity,
        refundedQuantity: orderItems.refundedQuantity,
      })
      .from(orderItems)
      .where(eq(orderItems.orderId, order.id));
    if (order.status === "paid") {
      await restockOrderItems(
        tx,
        order,
        new Map(
          items.map((item) => [item.id, item.quantity - item.refundedQuantity]),
        ),
      );
    }
    await tx
      .update(orderItems)
      .set({ refundedQuantity: sql`${orderItems.quantity}` })
      .where(eq(orderItems.orderId, order.id));

    await returnOrderGiftCards(tx, order, "restored");
    const status = isCancel ? "canceled" : "refunded";
    await tx
      .update(orders)
      .set({
        status,
        refundedAmount,
        refundedAt: new Date(),
        canceledAt: isCancel ? new Date() : null,
      })
      .where(eq(orders.id, order.id));
    return status;
  });
}

/** Cancels a paid order nothing was charged for, such as one a gift card paid in full, putting its stock and its gift card amount back. */
export async function cancelUnchargedOrder(
  db: Database,
  storeId: string,
  orderId: string,
  request: { id: string; reason: string | null; createdBy: string | null },
) {
  return db.transaction(async (tx) => {
    const [order] = await tx
      .select({
        id: orders.id,
        storeId: orders.storeId,
        status: orders.status,
        total: orders.total,
        shippedAt: orders.shippedAt,
        stripePaymentIntentId: orders.stripePaymentIntentId,
      })
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.storeId, storeId)))
      .for("update");
    if (!order) return "missing" as const;
    if (order.stripePaymentIntentId || order.total > 0) {
      return "charged" as const;
    }
    const [existing] = await tx
      .select({ id: orderRefunds.id })
      .from(orderRefunds)
      .where(
        and(
          eq(orderRefunds.id, request.id),
          eq(orderRefunds.orderId, order.id),
        ),
      );
    if (existing) return "canceled" as const;
    if (order.status !== "paid") return "not-refundable" as const;
    if (order.shippedAt) return "shipped" as const;

    const items = await tx
      .select({
        id: orderItems.id,
        quantity: orderItems.quantity,
        refundedQuantity: orderItems.refundedQuantity,
      })
      .from(orderItems)
      .where(eq(orderItems.orderId, order.id));
    await restockOrderItems(
      tx,
      order,
      new Map(
        items.map((item) => [item.id, item.quantity - item.refundedQuantity]),
      ),
    );
    await tx
      .update(orderItems)
      .set({ refundedQuantity: sql`${orderItems.quantity}` })
      .where(eq(orderItems.orderId, order.id));
    await tx.insert(orderRefunds).values({
      id: request.id,
      orderId: order.id,
      storeId: order.storeId,
      source: "dashboard",
      status: "succeeded",
      amount: 0,
      reason: request.reason,
      items: items
        .filter((item) => item.quantity > item.refundedQuantity)
        .map((item) => ({
          orderItemId: item.id,
          quantity: item.quantity - item.refundedQuantity,
        })),
      restock: true,
      cancel: true,
      createdBy: request.createdBy,
      appliedAt: new Date(),
    });
    await returnOrderGiftCards(tx, order, "restored");
    await tx
      .update(orders)
      .set({
        status: "canceled",
        refundedAt: new Date(),
        canceledAt: new Date(),
      })
      .where(eq(orders.id, order.id));
    return "canceled" as const;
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
  const [order] = await db
    .select({
      id: orders.id,
      status: orders.status,
      stripeAccountId: orders.stripeAccountId,
      email: orders.email,
      currency: orders.currency,
      total: orders.total,
      shippingTotal: orders.shippingTotal,
      shippingRateName: orders.shippingRateName,
      discountCode: orders.discountCode,
      discountTotal: orders.discountTotal,
      taxTotal: orders.taxTotal,
      giftCardTotal: orders.giftCardTotal,
      giftCardLast4: orderGiftCardLast4(),
      trackingNumber: orders.trackingNumber,
      paidAt: orders.paidAt,
    })
    .from(orders)
    .where(
      and(
        eq(orders.storeId, storeId),
        eq(orders.stripeCheckoutSessionId, sessionId),
      ),
    );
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

export type OrderTaxLookup =
  | { sessionId: string }
  | { paymentIntentId: string }
  | { orderId: string };

export interface OrderTaxState {
  id: string;
  stripeAccountId: string;
  status: (typeof orders.$inferSelect)["status"];
  paidAt: Date | null;
  total: number;
  discountTotal: number;
  giftCardTotal: number;
  refundedAmount: number;
  calculationId: string | null;
  transactionId: string | null;
  reversedAmount: number;
}

/** Locks an order taxed before its gift card while `sync` records or reverses its Stripe Tax transaction, then saves what `sync` returns. */
export async function syncOrderTaxRecord(
  db: Database,
  scope: { stripeAccountId: string } | { storeId: string },
  lookup: OrderTaxLookup,
  sync: (
    order: OrderTaxState,
  ) => Promise<{ transactionId: string; reversedAmount: number } | null>,
) {
  return db.transaction(async (tx) => {
    const [order] = await tx
      .select({
        id: orders.id,
        stripeAccountId: orders.stripeAccountId,
        status: orders.status,
        paidAt: orders.paidAt,
        total: orders.total,
        discountTotal: orders.discountTotal,
        giftCardTotal: orders.giftCardTotal,
        refundedAmount: orders.refundedAmount,
        calculationId: orders.stripeTaxCalculationId,
        transactionId: orders.stripeTaxTransactionId,
        reversedAmount: orders.taxReversedAmount,
      })
      .from(orders)
      .where(
        and(
          "storeId" in scope
            ? eq(orders.storeId, scope.storeId)
            : eq(orders.stripeAccountId, scope.stripeAccountId),
          "sessionId" in lookup
            ? eq(orders.stripeCheckoutSessionId, lookup.sessionId)
            : "paymentIntentId" in lookup
              ? eq(orders.stripePaymentIntentId, lookup.paymentIntentId)
              : eq(orders.id, lookup.orderId),
          isNotNull(orders.stripeTaxCalculationId),
        ),
      )
      .for("update");
    if (!order) return;
    const saved = await sync(order);
    if (!saved) return;
    await tx
      .update(orders)
      .set({
        stripeTaxTransactionId: saved.transactionId,
        taxReversedAmount: saved.reversedAmount,
      })
      .where(eq(orders.id, order.id));
  });
}
