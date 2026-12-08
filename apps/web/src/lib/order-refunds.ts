import {
  createOrderRefund,
  markOrderRefundFailed,
  type OrderRefundRequest,
  setOrderRefundStripeId,
} from "@skateshop/db/refunds";

import { syncChargeRefund } from "@/lib/checkout-sync";
import { getDb } from "@/lib/db";
import {
  getStripeRefundAmount,
  isDeclinedStripeError,
  maxRefundReasonLength,
} from "@/lib/refunds";
import { getStripe } from "@/lib/stripe";

export type RefundOrderResult =
  | "refunded"
  | "missing"
  | "not-refundable"
  | "shipped"
  | "nothing"
  | "too-many"
  | "declined";

/** Refunds a store's order on its Stripe account once per request ID, then records it through the same sync as a refund made in Stripe. */
export async function refundOrder(
  storeId: string,
  orderId: string,
  request: OrderRefundRequest,
): Promise<RefundOrderResult> {
  const db = await getDb();
  const result = await createOrderRefund(db, storeId, orderId, request);
  if (result.status !== "created" && result.status !== "existing") {
    return result.status;
  }

  const { refund, order } = result;
  if (refund.status === "failed") return "declined";

  const stripe = getStripe();
  const stripeAccount = { stripeAccount: order.stripeAccountId };
  const intent = await stripe.paymentIntents.retrieve(
    order.stripePaymentIntentId,
    { expand: ["latest_charge"] },
    stripeAccount,
  );
  const charge = intent.latest_charge;
  if (!charge || typeof charge === "string") {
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
        { ...stripeAccount, idempotencyKey: `order-refund/${refund.id}` },
      );
      await setOrderRefundStripeId(db, storeId, refund.id, created.id);
    } catch (error) {
      if (!isDeclinedStripeError(error)) throw error;
      console.error(`Stripe declined refund ${refund.id}`, error);
      await markOrderRefundFailed(db, storeId, refund.id);
      return "declined";
    }
  }

  await syncChargeRefund(order.stripeAccountId, charge.id);
  return "refunded";
}
