import {
  cancelOrder,
  listPendingCheckouts,
  markOrderPaid,
} from "@skateshop/db/checkout";

import {
  getCheckoutOutcome,
  getPaymentIntentId,
  getShippingAddress,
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

export async function expireStoreCheckouts(storeId: string) {
  const checkouts = await listPendingCheckouts(getDb(), storeId);
  const stripe = getStripe();

  await Promise.all(
    checkouts.map(async ({ stripeAccountId, sessionId }) => {
      try {
        await stripe.checkout.sessions
          .expire(sessionId, {}, { stripeAccount: stripeAccountId })
          .catch(() => undefined);
        await syncCheckoutSession(stripeAccountId, sessionId);
      } catch (error) {
        console.error("Could not close an open checkout", error);
      }
    }),
  );
}
