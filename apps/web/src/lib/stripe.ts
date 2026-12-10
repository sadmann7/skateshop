import { isLiveStripeKey } from "@skateshop/db/stripe-account";
import { env } from "@skateshop/env/server";
import { Stripe } from "stripe";

const globalForStripe = globalThis as { stripe?: Stripe };

export function getStripe() {
  const secretKey = env.STRIPE_SECRET_KEY;
  if (!secretKey) throw new Error("STRIPE_SECRET_KEY is not set.");

  globalForStripe.stripe ??= new Stripe(secretKey);
  return globalForStripe.stripe;
}

export function isStripeLiveMode() {
  return isLiveStripeKey(env.STRIPE_SECRET_KEY);
}
