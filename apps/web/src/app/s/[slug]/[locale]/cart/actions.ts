"use server";

import { getCheckoutStore, reserveOrder } from "@skateshop/db/checkout";
import {
  findCartDiscountCode,
  getCartDiscountCode,
} from "@skateshop/db/discounts";
import { consumeRateLimit } from "@skateshop/db/rate-limits";
import { listShippingRates } from "@skateshop/db/shipping";
import { optOutOfCartReminders } from "@skateshop/db/store-alerts";
import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";

import {
  addCartLine,
  capCartLines,
  emptyCart,
  isVariantId,
  parseCartEmail,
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
  type DiscountCodeError,
  getCartDiscount,
  getDiscountCodeError,
  parseDiscountCode,
} from "@/lib/cart-discount";
import { maxCartEmailLength } from "@/lib/cart-limits";
import { getCheckoutSessionParams, isCheckoutPolicyKind } from "@/lib/checkout";
import { getDb } from "@/lib/db";
import { isDemoCheckoutBlocked } from "@/lib/demo-store";
import { getTranslator } from "@/lib/i18n";
import {
  checkoutLimit,
  discountCodeLimit,
  getClientIp,
} from "@/lib/rate-limit";
import { getStorefront, getStorePolicyPages, pagePath } from "@/lib/storefront";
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
  | {
      error:
        | "soldOut"
        | "limit"
        | "orderLimit"
        | "full"
        | "unavailable"
        | "network";
    };

export interface CheckoutState {
  error:
    | "soldOut"
    | "orderLimit"
    | "empty"
    | "unavailable"
    | "demo"
    | "busy"
    | "failed"
    | "emailRequired"
    | "emailInvalid"
    | "discountUnknown"
    | "discountExpired"
    | "discountUsedUp"
    | "discountMinimum";
}

export type DiscountCodeState = {
  error: DiscountCodeError | "busy" | "network";
  at: number;
} | null;

const checkoutDiscountErrors = {
  unknown: "discountUnknown",
  expired: "discountExpired",
  usedUp: "discountUsedUp",
  minimum: "discountMinimum",
} as const satisfies Record<DiscountCodeError, CheckoutState["error"]>;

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
  if (inCart >= variant.inventory) return { error: "limit" };
  if (inCart >= store.lineQuantityLimit) return { error: "orderLimit" };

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
  const nextQuantity = variant
    ? Math.min(quantity, variant.inventory, store.lineQuantityLimit)
    : 0;
  await writeCart(store.id, {
    ...cart,
    lines: setCartLine(cart.lines, variantId, nextQuantity),
  });
}

function readCartContact(formData: FormData) {
  return {
    email: getField(formData, "email").trim().slice(0, maxCartEmailLength),
    wantsReminder: getField(formData, "wantsReminder") === "on",
  };
}

export async function saveCartContact(
  slug: string,
  localeSegment: string,
  formData: FormData,
) {
  const resolved = await resolveStorefront(slug, localeSegment);
  if (!resolved) return;
  const { store } = resolved.storefront;
  const cart = await readCart(store.id);
  if (cart.lines.length === 0) return;
  const { email, wantsReminder } = readCartContact(formData);
  await writeCart(store.id, { ...cart, email: email || null, wantsReminder });
}

export async function applyDiscountCode(
  slug: string,
  localeSegment: string,
  _state: DiscountCodeState,
  formData: FormData,
): Promise<DiscountCodeState> {
  const resolved = await resolveStorefront(slug, localeSegment);
  if (!resolved) return { error: "unknown", at: Date.now() };
  const { store } = resolved.storefront;
  const cart = await readCart(store.id);
  if (cart.lines.length === 0) return null;

  const db = await getDb();
  const rateLimit = await consumeRateLimit(
    db,
    `discount-code:${store.id}:${getClientIp(await headers())}`,
    discountCodeLimit,
  );
  if (!rateLimit.isAllowed) return { error: "busy", at: Date.now() };

  const code = parseDiscountCode(getField(formData, "discountCode"));
  const found = code
    ? await findCartDiscountCode(db, store.id, code)
    : undefined;
  const error = getDiscountCodeError(found, new Date());
  if (error || !found) return { error: error ?? "unknown", at: Date.now() };

  await writeCart(store.id, { ...cart, discountCodeId: found.id });
  return null;
}

export async function removeDiscountCode(slug: string, localeSegment: string) {
  const resolved = await resolveStorefront(slug, localeSegment);
  if (!resolved) return;
  const { store } = resolved.storefront;
  const cart = await readCart(store.id);
  await writeCart(store.id, { ...cart, discountCodeId: null });
}

export async function checkoutCart(
  slug: string,
  localeSegment: string,
  _state: CheckoutState | null,
  formData: FormData,
): Promise<CheckoutState> {
  const resolved = await resolveStorefront(slug, localeSegment);
  if (!resolved) return { error: "unavailable" };
  const { origin, storefront } = resolved;
  const contact = readCartContact(formData);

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

  const loaded = await loadCart(storefront);
  const { lines } = loaded;
  if (lines.length === 0) return { error: "empty" };
  const cart = {
    ...loaded.cart,
    email: contact.email || null,
    wantsReminder: contact.wantsReminder,
  };
  const cappedLines = capCartLines(cart.lines, store.lineQuantityLimit);
  if (cappedLines !== cart.lines) {
    await writeCart(store.id, { ...cart, lines: cappedLines });
    refresh();
    return { error: "orderLimit" };
  }
  const email = contact.email ? parseCartEmail(contact.email) : null;
  const hasReminderConsent =
    store.hasAbandonedCartReminders && contact.wantsReminder;
  if (contact.email && !email) {
    await writeCart(store.id, cart);
    return { error: "emailInvalid" };
  }
  if (hasReminderConsent && !email) {
    await writeCart(store.id, cart);
    return { error: "emailRequired" };
  }

  if (lines.some((line) => line.quantity > line.variant.inventory)) {
    refresh();
    return { error: "soldOut" };
  }

  let promotionCode: string | null = null;
  const discountCodeId =
    cart.discountCodeId &&
    getField(formData, "discountCodeId") === cart.discountCodeId
      ? cart.discountCodeId
      : null;
  if (discountCodeId) {
    const discountCode = await getCartDiscountCode(
      db,
      store.id,
      discountCodeId,
    );
    const discount =
      discountCode &&
      getCartDiscount(
        discountCode,
        lines.map((line) => ({
          unitPrice: line.variant.price,
          quantity: line.quantity,
        })),
      );
    const error =
      getDiscountCodeError(discountCode, new Date()) ??
      (discount && "error" in discount ? discount.error : null);
    if (error || !discountCode) {
      await writeCart(store.id, {
        ...cart,
        discountCodeId: error === "minimum" ? discountCodeId : null,
      });
      return { error: checkoutDiscountErrors[error ?? "unknown"] };
    }
    promotionCode = discountCode.stripePromotionCodeId;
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
  const shippingRates = await listShippingRates(
    db,
    store.id,
    storefront.locale,
  );
  const stripe = getStripe();
  const [logoFile, policyPages] = await Promise.all([
    loadCheckoutLogoFile(stripeAccount, storefront.store.logo),
    getStorePolicyPages(storefront.store, storefront.locale),
  ]);

  let session;
  try {
    session = await stripe.checkout.sessions.create(
      getCheckoutSessionParams({
        orderId,
        currency: store.currency,
        country: store.country,
        locale: storefront.locale,
        notice: store.isDemo
          ? getTranslator(storefront.locale)("demo.stripeNotice")
          : undefined,
        policyLinks: policyPages
          .filter((page) => isCheckoutPolicyKind(page.kind))
          .map((page) => ({
            label: page.title,
            url: new URL(storefront.href(pagePath(page.slug)), origin).href,
          })),
        branding: {
          name: storefront.store.name,
          accentColor: storefront.store.accentColor,
          colorMode: storefront.store.colorMode,
          logoFile,
        },
        items,
        shippingRates,
        promotionCode,
        customerEmail: email,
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
      { stripeAccount, idempotencyKey: `checkout-${orderId}` },
    );
  } catch (error) {
    console.error("Could not create a Stripe Checkout Session", error);
    await writeCart(store.id, cart);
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
    cartEmail: email,
    cartReminderConsentAt: hasReminderConsent ? new Date() : null,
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

export type CartReminderOptOutState = { status: "done" | "invalid" } | null;

export async function stopCartReminders(
  slug: string,
  localeSegment: string,
  token: string,
): Promise<CartReminderOptOutState> {
  const resolved = await resolveStorefront(slug, localeSegment);
  if (!resolved) return { status: "invalid" };
  const isStopped = await optOutOfCartReminders(
    await getDb(),
    resolved.storefront.store.id,
    token,
  );
  return { status: isStopped ? "done" : "invalid" };
}
