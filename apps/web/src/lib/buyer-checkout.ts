import type Stripe from "stripe";

import {
  type SavedBuyerAddress,
  setBuyerStripeCustomer,
  type SignedInBuyer,
} from "@skateshop/db/buyers";

import { isGoneStripeError } from "@/lib/checkout";
import { getDb } from "@/lib/db";
import { getStripe } from "@/lib/stripe";

function getShipping(
  address: SavedBuyerAddress | null,
): Stripe.Emptyable<Stripe.CustomerUpdateParams.Shipping> {
  if (!address) return "";
  return {
    name: address.name,
    address: {
      line1: address.line1,
      line2: address.line2 ?? "",
      city: address.city,
      state: address.state ?? "",
      postal_code: address.postalCode,
      country: address.country,
    },
  };
}

/** Points the buyer's Stripe customer on the store's account at their email and the chosen address, so Checkout fills them in, and returns its ID. */
export async function prepareBuyerCustomer(
  storeId: string,
  stripeAccount: string,
  buyer: SignedInBuyer,
  address: SavedBuyerAddress | null,
) {
  const stripe = getStripe();
  const shipping = getShipping(address);
  if (buyer.stripeCustomerId && buyer.stripeAccountId === stripeAccount) {
    try {
      await stripe.customers.update(
        buyer.stripeCustomerId,
        { email: buyer.email, shipping },
        { stripeAccount },
      );
      return buyer.stripeCustomerId;
    } catch (error) {
      if (!isGoneStripeError(error)) throw error;
    }
  }
  const customer = await stripe.customers.create(
    {
      email: buyer.email,
      ...(shipping ? { shipping } : {}),
      metadata: { buyerId: buyer.id },
    },
    { stripeAccount },
  );
  await setBuyerStripeCustomer(await getDb(), storeId, buyer.id, {
    accountId: stripeAccount,
    customerId: customer.id,
  });
  return customer.id;
}
