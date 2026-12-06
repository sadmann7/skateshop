"use server";

import {
  getCheckoutStore,
  getCheckoutVariant,
  reserveOrder,
} from "@skateshop/db/checkout";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";

import { getCheckoutSessionParams } from "@/lib/checkout";
import { getDb } from "@/lib/db";
import { getStorefront, productPath } from "@/lib/storefront";
import { getStripe } from "@/lib/stripe";
import {
  getDeploymentHostnames,
  getRootDomain,
  getStoreOrigin,
} from "@/lib/tenancy";

export interface BuyState {
  error: "soldOut" | "unavailable" | "failed";
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getField(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function buyVariant(
  _state: BuyState | null,
  formData: FormData,
): Promise<BuyState | null> {
  const slug = getField(formData, "slug");
  const localeSegment = getField(formData, "locale");
  const productSlug = getField(formData, "product");
  const variantId = getField(formData, "variantId");
  if (!uuidPattern.test(variantId)) return { error: "unavailable" };

  const origin = getStoreOrigin(
    (await headers()).get("host") ?? "",
    slug,
    getRootDomain(),
    getDeploymentHostnames(),
  );
  const storefront = origin && (await getStorefront(slug, localeSegment));
  if (!storefront) return { error: "unavailable" };

  const db = getDb();
  const store = await getCheckoutStore(db, storefront.store.id);
  if (!store?.canAcceptPayments || !store.stripeAccountId) {
    return { error: "unavailable" };
  }

  const variant = await getCheckoutVariant(
    db,
    storefront.store,
    storefront.locale,
    variantId,
  );
  if (!variant) return { error: "unavailable" };
  if (variant.inventory < 1) return { error: "soldOut" };

  const orderId = randomUUID();
  const items = [
    {
      variantId: variant.id,
      productName: variant.productName,
      variantName: variant.variantName,
      unitPrice: variant.price,
      quantity: 1,
    },
  ];
  const stripe = getStripe();
  const stripeAccount = store.stripeAccountId;

  let session;
  try {
    session = await stripe.checkout.sessions.create(
      getCheckoutSessionParams({
        orderId,
        currency: store.currency,
        country: store.country,
        locale: storefront.locale,
        items,
        successUrl: new URL(storefront.href("/checkout"), origin).href,
        cancelUrl: new URL(storefront.href(productPath(productSlug)), origin)
          .href,
        now: new Date(),
      }),
      { stripeAccount, idempotencyKey: `checkout-${orderId}` },
    );
  } catch (error) {
    console.error("Could not create a Stripe Checkout Session", error);
    return { error: "failed" };
  }

  const isReserved = await reserveOrder(db, {
    id: orderId,
    storeId: store.id,
    stripeAccountId: stripeAccount,
    stripeCheckoutSessionId: session.id,
    locale: storefront.locale,
    currency: store.currency,
    items,
  });
  if (!isReserved || !session.url) {
    await stripe.checkout.sessions
      .expire(session.id, {}, { stripeAccount })
      .catch((error: unknown) => {
        console.error("Could not expire a Stripe Checkout Session", error);
      });
    return { error: isReserved ? "failed" : "soldOut" };
  }

  redirect(session.url);
}
