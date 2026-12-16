import type Stripe from "stripe";

import {
  cancelOrder,
  listPendingCheckouts,
  markOrderPaid,
  syncOrderRefund,
} from "@skateshop/db/checkout";

import {
  getCheckoutOutcome,
  getPaymentIntentId,
  getSessionDiscount,
  getShippingAddress,
  getShippingCost,
  hasCheckoutSessionRunOut,
  isGoneStripeError,
} from "@/lib/checkout";
import { getDb } from "@/lib/db";
import { deliverOrderEmails } from "@/lib/order-email-delivery";
import { syncOrderTax } from "@/lib/order-tax";
import { getStripe } from "@/lib/stripe";

const sessionExpand = {
  expand: ["shipping_cost.shipping_rate", "discounts.promotion_code"],
};

export async function syncCheckoutSession(
  stripeAccountId: string,
  sessionId: string,
  options: { canRemind?: boolean } = {},
) {
  const session = await getStripe().checkout.sessions.retrieve(
    sessionId,
    sessionExpand,
    { stripeAccount: stripeAccountId },
  );
  return settleCheckoutSession(stripeAccountId, session, options);
}

async function settleCheckoutSession(
  stripeAccountId: string,
  session: Stripe.Checkout.Session,
  { canRemind = false }: { canRemind?: boolean } = {},
) {
  const outcome = getCheckoutOutcome(session);

  if (outcome === "paid") {
    await markOrderPaid(await getDb(), stripeAccountId, {
      sessionId: session.id,
      email: session.customer_details?.email ?? null,
      total: session.amount_total ?? 0,
      stripePaymentIntentId: getPaymentIntentId(session),
      shippingAddress: getShippingAddress(session),
      shippingTotal: getShippingCost(session).total,
      shippingRateName: getShippingCost(session).rateName,
      discount: getSessionDiscount(session),
      taxTotal: session.total_details?.amount_tax ?? 0,
    });
  } else if (outcome === "canceled") {
    await cancelOrder(await getDb(), stripeAccountId, session.id, {
      canRemind: canRemind && hasCheckoutSessionRunOut(session),
    });
  }
  if (outcome !== "pending") {
    await deleteGiftCardCoupon(stripeAccountId, session);
  }
  return outcome;
}

// A gift card checkout uses a one-off coupon of its own, which a promotion code's discount never is.
async function deleteGiftCardCoupon(
  stripeAccountId: string,
  session: Stripe.Checkout.Session,
) {
  const coupon = session.discounts?.find(
    (discount) => discount.coupon && !discount.promotion_code,
  )?.coupon;
  const couponId = typeof coupon === "string" ? coupon : coupon?.id;
  if (!couponId) return;
  await getStripe()
    .coupons.del(couponId, {}, { stripeAccount: stripeAccountId })
    .catch((error: unknown) => {
      if (!isGoneStripeError(error)) {
        console.error("Could not delete a gift card coupon", error);
      }
    });
}

export async function cancelCheckoutSession(
  stripeAccountId: string,
  sessionId: string,
) {
  return cancelOrder(await getDb(), stripeAccountId, sessionId);
}

export async function expireStoreCheckouts(storeId: string) {
  const checkouts = await listPendingCheckouts(await getDb(), storeId);

  for (let index = 0; index < checkouts.length; index += 10) {
    await Promise.all(
      checkouts
        .slice(index, index + 10)
        .map(async ({ stripeAccountId, sessionId }) => {
          const result = await releaseCheckoutSession(
            stripeAccountId,
            sessionId,
          );
          if (result === "open") {
            console.error(
              `Checkout ${sessionId} is still open after its store was archived`,
            );
          }
        }),
    );
  }
}

export type ReleaseResult = "released" | "completed" | "open" | null;

export async function releaseCheckoutSession(
  stripeAccountId: string,
  sessionId: string,
): Promise<ReleaseResult> {
  const stripe = getStripe();
  const stripeAccount = { stripeAccount: stripeAccountId };
  await stripe.checkout.sessions
    .expire(sessionId, {}, stripeAccount)
    .catch(() => null);

  let session: Stripe.Checkout.Session;
  try {
    session = await stripe.checkout.sessions.retrieve(
      sessionId,
      sessionExpand,
      stripeAccount,
    );
  } catch (error) {
    if (!isGoneStripeError(error)) {
      console.error("Could not settle an earlier checkout session", error);
      return null;
    }
    return cancelOrder(await getDb(), stripeAccountId, sessionId).then(
      () => "released" as const,
      (cancelError: unknown) => {
        console.error("Could not cancel an earlier order", cancelError);
        return null;
      },
    );
  }

  try {
    await settleCheckoutSession(stripeAccountId, session);
  } catch (error) {
    console.error("Could not settle an earlier checkout session", error);
    return null;
  }
  if (session.status === "open") return "open";
  return session.status === "complete" ? "completed" : "released";
}

export async function syncChargeRefund(
  stripeAccountId: string,
  chargeId: string,
  { isTaxRetried = true }: { isTaxRetried?: boolean } = {},
) {
  const stripe = getStripe();
  const stripeAccount = { stripeAccount: stripeAccountId };
  const charge = await stripe.charges.retrieve(chargeId, {}, stripeAccount);
  const paymentIntentId =
    typeof charge.payment_intent === "string"
      ? charge.payment_intent
      : charge.payment_intent?.id;
  if (!paymentIntentId) return "missing";

  const refunds = await stripe.refunds
    .list({ charge: chargeId, limit: 100 }, stripeAccount)
    .autoPagingToArray({ limit: 1000 });
  const refund = {
    paymentIntentId,
    amount: charge.amount,
    amountRefunded: charge.amount_refunded,
    isFullyRefunded: charge.refunded,
    refunds: refunds.map((stripeRefund) => ({
      id: stripeRefund.id,
      amount: stripeRefund.amount,
      status: stripeRefund.status,
      orderRefundId: stripeRefund.metadata?.orderRefundId ?? null,
    })),
  };
  let result = await syncOrderRefund(await getDb(), stripeAccountId, refund);
  if (result === "missing") {
    // The refund can arrive before the order's payment was recorded.
    const sessions = await stripe.checkout.sessions.list(
      { payment_intent: paymentIntentId, limit: 1 },
      stripeAccount,
    );
    const [session] = sessions.data;
    if (!session) return "missing";
    await syncCheckoutSession(stripeAccountId, session.id);
    result = await syncOrderRefund(await getDb(), stripeAccountId, refund);
  }
  await deliverOrderEmails({ stripeAccountId, paymentIntentId });
  if (result !== "missing" && result !== "ignored") {
    // The refund webhook retries a failed tax reversal, so other callers only log it.
    await syncOrderTax({ stripeAccountId }, { paymentIntentId }).catch(
      (error: unknown) => {
        if (isTaxRetried) throw error;
        console.error("Could not reverse a refunded order's tax", error);
      },
    );
  }
  return result;
}
