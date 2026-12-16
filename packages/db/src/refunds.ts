import { and, asc, eq, inArray, isNull, ne, sql } from "drizzle-orm";

import type { Database } from "./index.ts";

import { getItemsRefundAmount } from "./refund-amount.ts";
import {
  orderItems,
  type OrderRefundItem,
  orderRefunds,
  orders,
  users,
  variants,
} from "./schema/index.ts";
import { userDisplayName } from "./users.ts";

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export interface OrderRefundRequest {
  id: string;
  /** `full` refunds everything still refundable, shipping included; `items` refunds the given quantities. */
  mode: "full" | "items";
  items: OrderRefundItem[];
  reason: string | null;
  restock: boolean;
  /** Cancels a paid order that hasn't shipped, which refunds it in full. */
  cancel: boolean;
  createdBy: string | null;
  /** The amount the owner was shown, so a refund whose amount has changed since isn't made. */
  expectedAmount?: number;
}

export type CreateOrderRefundResult =
  | {
      status: "created" | "existing";
      refund: typeof orderRefunds.$inferSelect;
      order: {
        id: string;
        stripeAccountId: string;
        stripePaymentIntentId: string;
        total: number;
        refundedAmount: number;
      };
    }
  | {
      status:
        | "missing"
        | "not-refundable"
        | "shipped"
        | "nothing"
        | "too-many"
        | "changed";
    };

/** Records a refund an owner asked for on their store's order, once per request ID, with the amount worked out from the order's own prices. */
export async function createOrderRefund(
  db: Database,
  storeId: string,
  orderId: string,
  request: OrderRefundRequest,
): Promise<CreateOrderRefundResult> {
  return db.transaction(async (tx) => {
    const [order] = await tx
      .select({
        id: orders.id,
        status: orders.status,
        total: orders.total,
        subtotal: orders.subtotal,
        discountTotal: orders.discountTotal,
        shippingTotal: orders.shippingTotal,
        taxTotal: orders.taxTotal,
        giftCardTotal: orders.giftCardTotal,
        isTaxedBeforeGiftCard: sql<boolean>`${orders.stripeTaxCalculationId} is not null`,
        refundedAmount: orders.refundedAmount,
        shippedAt: orders.shippedAt,
        stripeAccountId: orders.stripeAccountId,
        stripePaymentIntentId: orders.stripePaymentIntentId,
      })
      .from(orders)
      .where(and(eq(orders.id, orderId), eq(orders.storeId, storeId)))
      .for("update");
    if (!order) return { status: "missing" };

    const [existing] = await tx
      .select()
      .from(orderRefunds)
      .where(
        and(
          eq(orderRefunds.id, request.id),
          eq(orderRefunds.orderId, order.id),
        ),
      );
    if (existing && order.stripePaymentIntentId) {
      return {
        status: "existing",
        refund: existing,
        order: { ...order, stripePaymentIntentId: order.stripePaymentIntentId },
      };
    }
    if (existing) return { status: "not-refundable" };

    if (
      !order.stripePaymentIntentId ||
      !["paid", "fulfilled"].includes(order.status)
    ) {
      return { status: "not-refundable" };
    }
    if (request.cancel && (order.status !== "paid" || order.shippedAt)) {
      return { status: "shipped" };
    }

    const items = await tx
      .select({
        id: orderItems.id,
        unitPrice: orderItems.unitPrice,
        quantity: orderItems.quantity,
        refundedQuantity: orderItems.refundedQuantity,
      })
      .from(orderItems)
      .where(
        and(eq(orderItems.orderId, order.id), eq(orderItems.storeId, storeId)),
      )
      .orderBy(asc(orderItems.id));
    const pending = await tx
      .select({ amount: orderRefunds.amount, items: orderRefunds.items })
      .from(orderRefunds)
      .where(
        and(
          eq(orderRefunds.orderId, order.id),
          eq(orderRefunds.status, "pending"),
          isNull(orderRefunds.appliedAt),
        ),
      );

    const pendingQuantity = new Map<string, number>();
    for (const refund of pending) {
      for (const item of refund.items) {
        pendingQuantity.set(
          item.orderItemId,
          (pendingQuantity.get(item.orderItemId) ?? 0) + item.quantity,
        );
      }
    }
    const remainingAmount =
      order.total -
      order.refundedAmount -
      pending.reduce((sum, refund) => sum + refund.amount, 0);
    const remaining = new Map(
      items.map((item) => [
        item.id,
        Math.max(
          0,
          item.quantity -
            item.refundedQuantity -
            (pendingQuantity.get(item.id) ?? 0),
        ),
      ]),
    );

    let refundItems: OrderRefundItem[];
    let amount: number;
    if (request.mode === "full" || request.cancel) {
      refundItems = items.flatMap((item) => {
        const quantity = remaining.get(item.id) ?? 0;
        return quantity > 0 ? [{ orderItemId: item.id, quantity }] : [];
      });
      amount = remainingAmount;
    } else {
      const requested = new Map<string, number>();
      for (const item of request.items) {
        if (!Number.isInteger(item.quantity) || item.quantity < 0) {
          return { status: "too-many" };
        }
        requested.set(
          item.orderItemId,
          (requested.get(item.orderItemId) ?? 0) + item.quantity,
        );
      }
      refundItems = [];
      amount = 0;
      for (const [orderItemId, quantity] of requested) {
        if (quantity === 0) continue;
        const item = items.find((candidate) => candidate.id === orderItemId);
        if (!item || quantity > (remaining.get(orderItemId) ?? 0)) {
          return { status: "too-many" };
        }
        refundItems.push({ orderItemId, quantity });
        amount += item.unitPrice * quantity;
      }
      amount = Math.min(getItemsRefundAmount(amount, order), remainingAmount);
    }
    if (amount <= 0) return { status: "nothing" };
    if (
      request.expectedAmount !== undefined &&
      request.expectedAmount !== amount
    ) {
      return { status: "changed" };
    }

    const [refund] = await tx
      .insert(orderRefunds)
      .values({
        id: request.id,
        orderId: order.id,
        storeId,
        source: "dashboard",
        amount,
        reason: request.reason,
        items: refundItems,
        restock: request.restock || request.cancel,
        cancel: request.cancel,
        createdBy: request.createdBy,
      })
      .returning();
    if (!refund) throw new Error("Refund was not recorded");

    return {
      status: "created",
      refund,
      order: { ...order, stripePaymentIntentId: order.stripePaymentIntentId },
    };
  });
}

/** Marks a dashboard refund failed when Stripe never created it, so its amount is refundable again. */
export async function markOrderRefundFailed(
  db: Database,
  storeId: string,
  refundId: string,
) {
  await db
    .update(orderRefunds)
    .set({ status: "failed" })
    .where(
      and(
        eq(orderRefunds.id, refundId),
        eq(orderRefunds.storeId, storeId),
        isNull(orderRefunds.appliedAt),
        isNull(orderRefunds.stripeRefundId),
      ),
    );
}

/** Lists an order's dashboard refunds that may not have reached Stripe, with the charge to look for them on. */
export async function listUnsentOrderRefunds(
  db: Database,
  storeId: string,
  orderId: string,
) {
  const rows = await db
    .select({
      id: orderRefunds.id,
      createdAt: orderRefunds.createdAt,
      stripeAccountId: orders.stripeAccountId,
      stripePaymentIntentId: orders.stripePaymentIntentId,
    })
    .from(orderRefunds)
    .innerJoin(
      orders,
      and(
        eq(orders.id, orderRefunds.orderId),
        eq(orders.storeId, orderRefunds.storeId),
      ),
    )
    .where(
      and(
        eq(orderRefunds.orderId, orderId),
        eq(orderRefunds.storeId, storeId),
        eq(orderRefunds.status, "pending"),
        isNull(orderRefunds.stripeRefundId),
        isNull(orderRefunds.appliedAt),
      ),
    );
  const [first] = rows;
  if (!first?.stripePaymentIntentId) return null;
  return {
    stripeAccountId: first.stripeAccountId,
    stripePaymentIntentId: first.stripePaymentIntentId,
    refunds: rows.map((row) => ({ id: row.id, createdAt: row.createdAt })),
  };
}

/** Records the Stripe refund a dashboard refund created, so a retry doesn't create it again. */
export async function setOrderRefundStripeId(
  db: Database,
  storeId: string,
  refundId: string,
  stripeRefundId: string,
) {
  await db
    .update(orderRefunds)
    .set({ stripeRefundId })
    .where(
      and(
        eq(orderRefunds.id, refundId),
        eq(orderRefunds.storeId, storeId),
        isNull(orderRefunds.stripeRefundId),
      ),
    );
}

/** Lists an order's refunds that went through or are still in flight, oldest first, with the name of who made each one from the dashboard. */
export async function listOrderRefunds(
  db: Database,
  storeId: string,
  orderId: string,
) {
  return db
    .select({
      id: orderRefunds.id,
      source: orderRefunds.source,
      amount: orderRefunds.amount,
      reason: orderRefunds.reason,
      items: orderRefunds.items,
      restock: orderRefunds.restock,
      cancel: orderRefunds.cancel,
      status: orderRefunds.status,
      stripeRefundId: orderRefunds.stripeRefundId,
      appliedAt: orderRefunds.appliedAt,
      createdAt: orderRefunds.createdAt,
      createdByName: userDisplayName,
    })
    .from(orderRefunds)
    .leftJoin(users, eq(users.id, orderRefunds.createdBy))
    .where(
      and(
        eq(orderRefunds.orderId, orderId),
        eq(orderRefunds.storeId, storeId),
        ne(orderRefunds.status, "failed"),
      ),
    )
    .orderBy(asc(orderRefunds.createdAt));
}

export interface StripeRefund {
  id: string;
  amount: number;
  status: string | null;
  orderRefundId: string | null;
}

export async function restockOrderItems(
  tx: Transaction,
  order: { id: string; storeId: string },
  quantities: Map<string, number>,
) {
  if (quantities.size === 0) return;
  const items = await tx
    .select({
      id: orderItems.id,
      variantId: orderItems.variantId,
      quantity: orderItems.quantity,
      restockedQuantity: orderItems.restockedQuantity,
    })
    .from(orderItems)
    .where(
      and(
        eq(orderItems.orderId, order.id),
        inArray(orderItems.id, [...quantities.keys()]),
      ),
    )
    .orderBy(asc(orderItems.variantId));

  for (const item of items) {
    const count = Math.min(
      quantities.get(item.id) ?? 0,
      item.quantity - item.restockedQuantity,
    );
    if (count <= 0) continue;
    await tx
      .update(orderItems)
      .set({
        restockedQuantity: sql`${orderItems.restockedQuantity} + ${count}`,
      })
      .where(eq(orderItems.id, item.id));
    if (!item.variantId) continue;
    await tx
      .update(variants)
      .set({ inventory: sql`${variants.inventory} + ${count}` })
      .where(
        and(
          eq(variants.id, item.variantId),
          eq(variants.storeId, order.storeId),
        ),
      );
  }
}

function getShareOfOrder(
  order: { total: number },
  charge: { amount: number },
  amount: number,
) {
  return charge.amount > 0
    ? Math.min(order.total, Math.round((order.total * amount) / charge.amount))
    : 0;
}

/** Records each Stripe refund on an order once it succeeds, applying the items and restock a dashboard refund asked for, and returns whether one canceled the order. */
export async function applyStripeRefunds(
  tx: Transaction,
  order: {
    id: string;
    storeId: string;
    total: number;
    shippedAt: Date | null;
  },
  charge: { amount: number },
  refunds: StripeRefund[],
) {
  let isCancel = false;

  for (const stripeRefund of refunds) {
    const [byRequest] = stripeRefund.orderRefundId
      ? await tx
          .select()
          .from(orderRefunds)
          .where(
            and(
              eq(orderRefunds.id, stripeRefund.orderRefundId),
              eq(orderRefunds.orderId, order.id),
            ),
          )
      : [];
    const [byStripeId] = byRequest
      ? [byRequest]
      : await tx
          .select()
          .from(orderRefunds)
          .where(eq(orderRefunds.stripeRefundId, stripeRefund.id));

    let row = byStripeId;
    if (!row) {
      [row] = await tx
        .insert(orderRefunds)
        .values({
          orderId: order.id,
          storeId: order.storeId,
          source: "stripe",
          stripeRefundId: stripeRefund.id,
          amount: getShareOfOrder(order, charge, stripeRefund.amount),
        })
        .returning();
      if (!row) continue;
    } else if (!row.stripeRefundId) {
      await tx
        .update(orderRefunds)
        .set({ stripeRefundId: stripeRefund.id })
        .where(eq(orderRefunds.id, row.id));
    }

    const isCancelRow = row.cancel && !order.shippedAt;
    if (row.appliedAt) {
      if (isCancelRow) isCancel = true;
      continue;
    }
    if (stripeRefund.status === "succeeded") {
      for (const item of row.items) {
        await tx
          .update(orderItems)
          .set({
            refundedQuantity: sql`least(${orderItems.quantity}, ${orderItems.refundedQuantity} + ${item.quantity})`,
          })
          .where(
            and(
              eq(orderItems.id, item.orderItemId),
              eq(orderItems.orderId, order.id),
            ),
          );
      }
      if (row.restock && (isCancelRow || !row.cancel)) {
        await restockOrderItems(
          tx,
          order,
          new Map(row.items.map((item) => [item.orderItemId, item.quantity])),
        );
      }
      await tx
        .update(orderRefunds)
        .set({
          status: "succeeded",
          amount: getShareOfOrder(order, charge, stripeRefund.amount),
          cancel: isCancelRow,
          restock: row.restock && (isCancelRow || !row.cancel),
          appliedAt: sql`now()`,
        })
        .where(eq(orderRefunds.id, row.id));
      if (isCancelRow) isCancel = true;
    } else if (
      stripeRefund.status === "failed" ||
      stripeRefund.status === "canceled"
    ) {
      await tx
        .update(orderRefunds)
        .set({ status: "failed" })
        .where(eq(orderRefunds.id, row.id));
    }
  }

  return { isCancel };
}
