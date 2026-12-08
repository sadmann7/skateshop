"use server";

import { getCheckoutStore, reserveOrder } from "@skateshop/db/checkout";
import { consumeRateLimit } from "@skateshop/db/rate-limits";
import { listShippingRates } from "@skateshop/db/shipping";
import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";

import {
  addCartLine,
  emptyCart,
  isVariantId,
  maxLineQuantity,
  setCartLine,
} from "@/lib/cart";
import {
  listCartVariants,
  loadCart,
  readCart,
  releaseCartCheckout,
  writeCart,
} from "@/lib/cart-cookie";
import {
  canRemindAbandonedCarts,
  getCheckoutSessionParams,
  isMarketingConsentError,
} from "@/lib/checkout";
import { getDb } from "@/lib/db";
import { isDemoCheckoutBlocked } from "@/lib/demo-store";
import { getTranslator } from "@/lib/i18n";
import { checkoutLimit, getClientIp } from "@/lib/rate-limit";
import { getStorefront } from "@/lib/storefront";
import { getStripe, isStripeLiveMode } from "@/lib/stripe";
import { loadCheckoutLogoFile } from "@/lib/stripe-branding";
import { defaultTaxCode } from "@/lib/tax";
import {
  getCustomDomainHostname,
  getDeploymentHostnames,
  getDomainStoreSegment,
  getRootDomain,
  getStoreOrigin,
  getStoreSegment,
} from "@/lib/tenancy";

export type AddToCartState =
  | { status: "added"; at: number }
  | { error: "soldOut" | "limit" | "full" | "unavailable" };

export interface CheckoutState {
  error: "soldOut" | "empty" | "unavailable" | "demo" | "busy" | "failed";
}

function getField(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

async function resolveStorefront(slug: string, localeSegment: string) {
  const host = (await headers()).get("host") ?? "";
  const rootDomain = getRootDomain();
  const deploymentHostnames = getDeploymentHostnames();
  const domainHostname = getCustomDomainHostname(
    host,
    rootDomain,
    deploymentHostnames,
  );
  if (domainHostname) {
    const storefront = await getStorefront(
      getDomainStoreSegment(slug, host),
      localeSegment,
    );
    if (storefront?.store.domain?.hostname !== domainHostname) return null;
    return storefront.origin ? { origin: storefront.origin, storefront } : null;
  }

  const origin = getStoreOrigin(host, slug, rootDomain, deploymentHostnames);
  if (!origin) return null;
  const storefront = await getStorefront(
    getStoreSegment(slug, host, rootDomain),
    localeSegment,
  );
  return storefront ? { origin, storefront } : null;
}

export async function addToCart(
  _state: AddToCartState | null,
  formData: FormData,
): Promise<AddToCartState> {
  const variantId = getField(formData, "variantId").toLowerCase();
  if (!isVariantId(variantId)) return { error: "unavailable" };

  const resolved = await resolveStorefront(
    getField(formData, "slug"),
    getField(formData, "locale"),
  );
  if (!resolved) return { error: "unavailable" };
  const { storefront } = resolved;
  const { store } = storefront;

  const cart = await readCart(store.id);
  const [variant] = await listCartVariants(storefront, cart, [variantId]);
  if (!variant) return { error: "unavailable" };
  if (variant.inventory < 1) return { error: "soldOut" };

  const inCart =
    cart.lines.find((line) => line.variantId === variant.id)?.quantity ?? 0;
  if (inCart >= Math.min(variant.inventory, maxLineQuantity)) {
    return { error: "limit" };
  }

  const lines = addCartLine(cart.lines, variant.id, 1);
  if (lines === cart.lines) return { error: "full" };

  await writeCart(store.id, { ...cart, lines });
  return { status: "added", at: Date.now() };
}

export async function updateCartLine(
  slug: string,
  localeSegment: string,
  variantId: string,
  quantity: number,
) {
  if (!isVariantId(variantId)) return;
  const resolved = await resolveStorefront(slug, localeSegment);
  if (!resolved) return;
  const { storefront } = resolved;
  const { store } = storefront;

  const cart = await readCart(store.id);
  const [variant] = await listCartVariants(storefront, cart, [variantId]);
  const nextQuantity = variant ? Math.min(quantity, variant.inventory) : 0;
  await writeCart(store.id, {
    ...cart,
    lines: setCartLine(cart.lines, variantId, nextQuantity),
  });
}

export async function checkoutCart(
  slug: string,
  localeSegment: string,
  _state: CheckoutState | null,
): Promise<CheckoutState> {
  const resolved = await resolveStorefront(slug, localeSegment);
  if (!resolved) return { error: "unavailable" };
  const { origin, storefront } = resolved;

  const db = await getDb();
  const store = await getCheckoutStore(db, storefront.store.id);
  if (store && isDemoCheckoutBlocked(store, isStripeLiveMode())) {
    return { error: "demo" };
  }
  if (!store?.canAcceptPayments || !store.stripeAccountId) {
    return { error: "unavailable" };
  }
  const stripeAccount = store.stripeAccountId;

  const release = await releaseCartCheckout(store.id, await readCart(store.id));
  if (release.status === "completed") {
    await writeCart(store.id, emptyCart);
    redirect(
      `${storefront.href("/checkout")}?session_id=${encodeURIComponent(release.sessionId)}`,
    );
  }
  if (release.status === "open" || release.status === "failed") {
    return { error: "failed" };
  }

  const { cart, lines } = await loadCart(storefront);
  if (lines.length === 0) return { error: "empty" };
  if (lines.some((line) => line.quantity > line.variant.inventory)) {
    refresh();
    return { error: "soldOut" };
  }

  const rateLimit = await consumeRateLimit(
    db,
    `checkout:${store.id}:${getClientIp(await headers())}`,
    checkoutLimit,
  );
  if (!rateLimit.isAllowed) return { error: "busy" };

  const orderId = randomUUID();
  const items = lines.map(({ variant, quantity }) => ({
    variantId: variant.id,
    productName: variant.productName,
    variantName: variant.variantName,
    unitPrice: variant.price,
    quantity,
  }));
  const shippingRates = await listShippingRates(db, store.id);
  const stripe = getStripe();
  const logoFile = await loadCheckoutLogoFile(
    stripeAccount,
    storefront.store.logo,
  );

  const createSession = (askMarketingConsent: boolean, keySuffix = "") =>
    stripe.checkout.sessions.create(
      getCheckoutSessionParams({
        orderId,
        currency: store.currency,
        country: store.country,
        locale: storefront.locale,
        notice: store.isDemo
          ? getTranslator(storefront.locale)("demo.stripeNotice")
          : undefined,
        branding: {
          name: storefront.store.name,
          accentColor: storefront.store.accentColor,
          colorMode: storefront.store.colorMode,
          logoFile,
        },
        items,
        shippingRates,
        allowPromotionCodes: store.hasDiscountCodes,
        askMarketingConsent,
        tax: store.isTaxEnabled
          ? { taxCode: store.taxCode ?? defaultTaxCode }
          : null,
        successUrl: new URL(storefront.href("/checkout"), origin).href,
        cancelUrl: new URL(
          `${storefront.href("/cart")}?checkout=canceled`,
          origin,
        ).href,
        now: new Date(),
      }),
      { stripeAccount, idempotencyKey: `checkout-${orderId}${keySuffix}` },
    );

  let session;
  try {
    const askMarketingConsent = canRemindAbandonedCarts(store);
    session = await createSession(askMarketingConsent).catch(
      (error: unknown) => {
        if (!askMarketingConsent || !isMarketingConsentError(error)) {
          throw error;
        }
        console.warn(
          "A store asks for marketing consent before accepting Stripe's terms for it",
          error,
        );
        return createSession(false, "-without-consent");
      },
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
    if (!isReserved) refresh();
    return { error: isReserved ? "failed" : "soldOut" };
  }

  await writeCart(store.id, {
    ...cart,
    checkout: { sessionId: session.id, orderId },
  });
  redirect(session.url);
}

export async function clearCheckedOutCart(
  slug: string,
  localeSegment: string,
  sessionId: string,
) {
  const resolved = await resolveStorefront(slug, localeSegment);
  if (!resolved) return;
  const { store } = resolved.storefront;

  const cart = await readCart(store.id);
  if (cart.checkout?.sessionId !== sessionId) return;
  await writeCart(store.id, emptyCart);
}
