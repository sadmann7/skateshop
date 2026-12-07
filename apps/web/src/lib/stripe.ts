import { isLiveStripeKey } from "@skateshop/db/stripe-account";
import { Stripe } from "stripe";

const globalForStripe = globalThis as { stripe?: Stripe };

export function getStripe() {
  const secretKey = process.env.STRIPE_SECRET_KEY;
  if (!secretKey) throw new Error("STRIPE_SECRET_KEY is not set.");

  globalForStripe.stripe ??= new Stripe(secretKey);
  return globalForStripe.stripe;
}

export function isStripeLiveMode() {
  return isLiveStripeKey(process.env.STRIPE_SECRET_KEY);
}
