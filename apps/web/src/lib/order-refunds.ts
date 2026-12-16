import type Stripe from "stripe";

import { cancelUnchargedOrder } from "@skateshop/db/checkout";
import {
  createOrderRefund,
  listUnsentOrderRefunds,
  markOrderRefundFailed,
  type OrderRefundRequest,
  setOrderRefundStripeId,
} from "@skateshop/db/refunds";

import { syncChargeRefund } from "@/lib/checkout-sync";
import { getDb } from "@/lib/db";
import { syncOrderTax } from "@/lib/order-tax";
import {
  getStripeRefundAmount,
  isDeclinedStripeError,
  maxRefundReasonLength,
  reconcileUnsentRefunds,
} from "@/lib/refunds";
import { getStripe } from "@/lib/stripe";

export type RefundOrderResult =
  | "refunded"
  | "missing"
  | "not-refundable"
  | "shipped"
  | "nothing"
  | "too-many"
  | "changed"
  | "declined";

// Keeps every refund request far inside the cutoff reconcileUnsentRefunds waits before freeing one.
const stripeLimits = { timeout: 20_000, maxNetworkRetries: 1 };

async function getCharge(
  stripe: Stripe,
  stripeAccountId: string,
  paymentIntentId: string,
) {
  const intent = await stripe.paymentIntents.retrieve(
    paymentIntentId,
    { expand: ["latest_charge"] },
    { stripeAccount: stripeAccountId, ...stripeLimits },
  );
  const charge = intent.latest_charge;
  return charge && typeof charge !== "string" ? charge : null;
}

async function settleUnsentRefunds(
  stripe: Stripe,
  storeId: string,
  orderId: string,
) {
  const db = await getDb();
  const unsent = await listUnsentOrderRefunds(db, storeId, orderId);
  if (!unsent) return;

  const charge = await getCharge(
    stripe,
    unsent.stripeAccountId,
    unsent.stripePaymentIntentId,
  );
  const stripeRefunds = charge
    ? await stripe.refunds
        .list(
          { charge: charge.id, limit: 100 },
          { stripeAccount: unsent.stripeAccountId },
        )
        .autoPagingToArray({ limit: 1000 })
    : [];
  const { found, missing } = reconcileUnsentRefunds(
    unsent.refunds,
    stripeRefunds.map((refund) => ({
      id: refund.id,
      orderRefundId: refund.metadata?.orderRefundId ?? null,
    })),
  );
  for (const refund of found) {
    await setOrderRefundStripeId(db, storeId, refund.id, refund.stripeRefundId);
  }
  for (const id of missing) await markOrderRefundFailed(db, storeId, id);
  if (charge && found.length > 0) {
    await syncChargeRefund(unsent.stripeAccountId, charge.id, {
      isTaxRetried: false,
    });
  }
}

/** Refunds a store's order on its Stripe account once per request ID, then records it through the same sync as a refund made in Stripe. */
export async function refundOrder(
  storeId: string,
  orderId: string,
  request: OrderRefundRequest,
): Promise<RefundOrderResult> {
  const db = await getDb();
  if (request.cancel) {
    const uncharged = await cancelUnchargedOrder(db, storeId, orderId, request);
    if (uncharged !== "charged") {
      // No refund webhook follows a cancel without a charge, so its tax reversal is retried by canceling again.
      if (uncharged === "canceled" || uncharged === "not-refundable") {
        await syncOrderTax({ storeId }, { orderId });
      }
      return uncharged === "canceled" ? "refunded" : uncharged;
    }
  }

  const stripe = getStripe();
  await settleUnsentRefunds(stripe, storeId, orderId);

  const result = await createOrderRefund(db, storeId, orderId, request);
  if (result.status !== "created" && result.status !== "existing") {
    return result.status;
  }

  const { refund, order } = result;
  if (refund.status === "failed") return "declined";

  const stripeAccount = { stripeAccount: order.stripeAccountId };
  const charge = await getCharge(
    stripe,
    order.stripeAccountId,
    order.stripePaymentIntentId,
  );
  if (!charge) {
    await markOrderRefundFailed(db, storeId, refund.id);
    return "not-refundable";
  }

  if (!refund.stripeRefundId && !refund.appliedAt) {
    try {
      const created = await stripe.refunds.create(
        {
          charge: charge.id,
          amount: getStripeRefundAmount({
            refundAmount: refund.amount,
            orderTotal: order.total,
            orderRefundedAmount: order.refundedAmount,
            chargeAmount: charge.amount,
            chargeAmountRefunded: charge.amount_refunded,
          }),
          reason: "requested_by_customer",
          metadata: {
            orderRefundId: refund.id,
            orderId: refund.orderId,
            ...(refund.reason
              ? { reason: refund.reason.slice(0, maxRefundReasonLength) }
              : {}),
          },
        },
        {
          ...stripeAccount,
          ...stripeLimits,
          idempotencyKey: `order-refund/${refund.id}`,
        },
      );
      await setOrderRefundStripeId(db, storeId, refund.id, created.id);
    } catch (error) {
      if (!isDeclinedStripeError(error)) throw error;
      console.error(`Stripe declined refund ${refund.id}`, error);
      await markOrderRefundFailed(db, storeId, refund.id);
      return "declined";
    }
  }

  await syncChargeRefund(order.stripeAccountId, charge.id, {
    isTaxRetried: false,
  });
  return "refunded";
}
