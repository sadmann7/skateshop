import type { NextRequest } from "next/server";

import { env } from "@skateshop/env/server";

import { expireTag } from "@/lib/cache-tags";
import { getAccountId } from "@/lib/connect";
import { syncStripeAccount } from "@/lib/connect-sync";
import { getStripe } from "@/lib/stripe";

export async function POST(request: NextRequest) {
  const secret = env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    console.error("STRIPE_WEBHOOK_SECRET is not set.");
    return new Response("Webhook not configured", { status: 500 });
  }

  const stripe = getStripe();
  let notification: ReturnType<typeof stripe.parseEventNotification>;
  try {
    notification = stripe.parseEventNotification(
      await request.text(),
      request.headers.get("stripe-signature") ?? "",
      secret,
    );
  } catch (error) {
    console.error("Stripe webhook verification failed", error);
    return new Response("Invalid signature", { status: 400 });
  }

  const accountId = getAccountId(notification);
  if (accountId) await syncStripeAccount(accountId, expireTag);

  return new Response(null, { status: 204 });
}
