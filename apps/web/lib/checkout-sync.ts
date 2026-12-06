import type Stripe from "stripe";

import { cancelOrder, markOrderPaid } from "@skateshop/db/checkout";

import {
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
  return settleCheckoutSession(stripeAccountId, session);
}

async function settleCheckoutSession(
  stripeAccountId: string,
  session: Stripe.Checkout.Session,
) {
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
      {},
      stripeAccount,
    );
  } catch (error) {
    if (!isGoneStripeError(error)) {
      console.error("Could not settle an earlier checkout session", error);
      return null;
    }
    return cancelOrder(getDb(), stripeAccountId, sessionId).then(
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
