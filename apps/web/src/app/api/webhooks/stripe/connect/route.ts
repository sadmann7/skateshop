import type { NextRequest } from "next/server";
import type Stripe from "stripe";

import { env } from "@skateshop/env/server";

import { cacheTags, expireTag } from "@/lib/cache-tags";
import { isGoneStripeError } from "@/lib/checkout";
import {
  cancelCheckoutSession,
  syncChargeRefund,
  syncCheckoutSession,
} from "@/lib/checkout-sync";
import { deliverOrderEmails } from "@/lib/order-email-delivery";
import { syncOrderTax } from "@/lib/order-tax";
import { getStripe } from "@/lib/stripe";
import { scheduleWebhookDelivery } from "@/lib/webhook-delivery";

const syncedEvents = new Set<Stripe.Event.Type>([
  "checkout.session.completed",
  "checkout.session.async_payment_succeeded",
  "checkout.session.expired",
]);

export async function POST(request: NextRequest) {
  const secret = env.STRIPE_CONNECT_WEBHOOK_SECRET;
  if (!secret) {
    console.error("STRIPE_CONNECT_WEBHOOK_SECRET is not set.");
    return new Response("Webhook not configured", { status: 500 });
  }

  let event: Stripe.Event;
  try {
    event = getStripe().webhooks.constructEvent(
      await request.text(),
      request.headers.get("stripe-signature") ?? "",
      secret,
    );
  } catch (error) {
    console.error("Stripe Connect webhook verification failed", error);
    return new Response("Invalid signature", { status: 400 });
  }

  if (!event.account) return new Response(null, { status: 204 });
  expireTag(cacheTags.payments(event.account));
  scheduleWebhookDelivery();

  if (
    event.type === "charge.refunded" ||
    event.type === "charge.refund.updated"
  ) {
    const object = event.data.object;
    const chargeId =
      object.object === "charge"
        ? object.id
        : typeof object.charge === "string"
          ? object.charge
          : object.charge?.id;
    if (chargeId) {
      try {
        await syncChargeRefund(event.account, chargeId);
      } catch (error) {
        if (!isGoneStripeError(error)) throw error;
        console.error("Stripe no longer has this charge", error);
      }
    }
    return new Response(null, { status: 204 });
  }

  if (!event.type.startsWith("checkout.session.")) {
    return new Response(null, { status: 204 });
  }
  const session = event.data.object as Stripe.Checkout.Session;

  if (event.type === "checkout.session.async_payment_failed") {
    await cancelCheckoutSession(event.account, session.id);
  } else if (syncedEvents.has(event.type)) {
    try {
      await syncCheckoutSession(event.account, session.id, {
        canRemind: event.type === "checkout.session.expired",
      });
    } catch (error) {
      if (!isGoneStripeError(error)) throw error;
      console.error("Stripe no longer has this checkout session", error);
    }
    await deliverOrderEmails({
      stripeAccountId: event.account,
      sessionId: session.id,
    });
    await syncOrderTax(
      { stripeAccountId: event.account },
      { sessionId: session.id },
    );
  }

  return new Response(null, { status: 204 });
}
