import { and, asc, eq, gt, isNotNull } from "drizzle-orm";

import type { Database } from "./index.ts";

import { listOrderTimeline } from "./order-events.ts";
import { getStoreOrder } from "./orders.ts";
import { getDefaultReviewAuthorName, listOrderReviews } from "./reviews.ts";
import { orderRefunds, orders } from "./schema/index.ts";

const statusTokenPattern = /^[0-9a-f]{64}$/;

export type OrderStatusEntry =
  | {
      kind: "placed" | "paid" | "expired" | "canceled";
      id: string;
      time: Date;
    }
  | {
      kind: "shipped" | "tracking_updated";
      id: string;
      time: Date;
      trackingNumber: string | null;
    }
  | { kind: "refunded"; id: string; time: Date; amount: number };

/** Loads what a buyer may see of a store's order from its status token: items, totals, status, tracking and history, or null when the store has no order with that token. */
export async function getOrderByStatusToken(
  db: Database,
  storeId: string,
  token: string,
) {
  if (!statusTokenPattern.test(token)) return null;

  const [match] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(and(eq(orders.statusToken, token), eq(orders.storeId, storeId)));
  if (!match) return null;

  const [order, timeline, refunds, reviews] = await Promise.all([
    getStoreOrder(db, storeId, match.id),
    listOrderTimeline(db, storeId, match.id),
    db
      .select({
        id: orderRefunds.id,
        amount: orderRefunds.amount,
        time: orderRefunds.appliedAt,
      })
      .from(orderRefunds)
      .where(
        and(
          eq(orderRefunds.orderId, match.id),
          eq(orderRefunds.storeId, storeId),
          eq(orderRefunds.status, "succeeded"),
          isNotNull(orderRefunds.appliedAt),
          gt(orderRefunds.amount, 0),
        ),
      )
      .orderBy(asc(orderRefunds.appliedAt)),
    listOrderReviews(db, storeId, match.id),
  ]);
  if (!order) return null;

  const history: OrderStatusEntry[] = [];
  for (const entry of timeline) {
    if (entry.type !== "event") continue;
    if (entry.kind === "shipped" || entry.kind === "tracking_updated") {
      history.push({
        kind: entry.kind,
        id: entry.id,
        time: entry.time,
        trackingNumber: entry.body,
      });
    } else if (entry.kind !== "note") {
      history.push({ kind: entry.kind, id: entry.id, time: entry.time });
    }
  }

  for (const refund of refunds) {
    if (!refund.time) continue;
    history.push({
      kind: "refunded",
      id: refund.id,
      time: refund.time,
      amount: refund.amount,
    });
  }
  if (refunds.length === 0 && order.refundedAmount > 0) {
    history.push({
      kind: "refunded",
      id: "refunded",
      time: order.refundedAt ?? order.updatedAt,
      amount: order.refundedAmount,
    });
  }
  if (order.status === "canceled" && order.paidAt && order.canceledAt) {
    history.push({ kind: "canceled", id: "canceled", time: order.canceledAt });
  }
  history.sort((a, b) => a.time.getTime() - b.time.getTime());

  return {
    id: order.id,
    status: order.status,
    locale: order.locale,
    currency: order.currency,
    subtotal: order.subtotal,
    total: order.total,
    shippingTotal: order.shippingTotal,
    shippingRateName: order.shippingRateName,
    discountCode: order.discountCode,
    discountTotal: order.discountTotal,
    giftCardTotal: order.giftCardTotal,
    giftCardLast4: order.giftCardLast4,
    taxTotal: order.taxTotal,
    refundedAmount: order.refundedAmount,
    trackingNumber: order.trackingNumber,
    paidAt: order.paidAt,
    createdAt: order.createdAt,
    items: order.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      productName: item.productName,
      variantName: item.variantName,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      refundedQuantity: item.refundedQuantity,
      image: item.image,
    })),
    history,
    defaultReviewAuthorName: getDefaultReviewAuthorName(
      order.shippingAddress?.name,
    ),
    reviews,
  };
}

export type BuyerOrder = NonNullable<
  Awaited<ReturnType<typeof getOrderByStatusToken>>
>;
