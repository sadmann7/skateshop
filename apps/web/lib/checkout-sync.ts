import { cancelOrder, markOrderPaid } from "@skateshop/db/checkout";

import {
  type CheckoutOutcome,
  getCheckoutOutcome,
  getPaymentIntentId,
  getShippingAddress,
  isGoneStripeError,
} from "@/lib/checkout";
import { getDb } from "@/lib/db";
import { getStripe } from "@/lib/stripe";

export async function syncCheckoutSession(
  stripeAccountId: string,
  sessionId: string,
) {
  const session = await getStripe().checkout.sessions.retrieve(
    sessionId,
    {},
    { stripeAccount: stripeAccountId },
  );
  const outcome = getCheckoutOutcome(session);

  if (outcome === "paid") {
    await markOrderPaid(getDb(), stripeAccountId, {
      sessionId: session.id,
      email: session.customer_details?.email ?? null,
      total: session.amount_total ?? 0,
      stripePaymentIntentId: getPaymentIntentId(session),
      shippingAddress: getShippingAddress(session),
    });
  } else if (outcome === "canceled") {
    await cancelOrder(getDb(), stripeAccountId, session.id);
  }
  return outcome;
}

export async function cancelCheckoutSession(
  stripeAccountId: string,
  sessionId: string,
) {
  return cancelOrder(getDb(), stripeAccountId, sessionId);
}

export async function releaseCheckoutSession(
  stripeAccountId: string,
  sessionId: string,
) {
  await getStripe()
    .checkout.sessions.expire(sessionId, {}, { stripeAccount: stripeAccountId })
    .catch(() => null);
  return syncCheckoutSession(stripeAccountId, sessionId).catch(
    (error: unknown): CheckoutOutcome | null => {
      if (isGoneStripeError(error)) return "canceled";
      console.error("Could not settle an earlier checkout session", error);
      return null;
    },
  );
}
