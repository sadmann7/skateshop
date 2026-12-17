"use server";

import {
  getBuyerAddress,
  listOrderLinesByStatusToken,
} from "@skateshop/db/buyers";
import {
  getCheckoutStore,
  type OrderTaxCalculation,
  reserveOrder,
} from "@skateshop/db/checkout";
import {
  findCartDiscountCode,
  getCartDiscountCode,
} from "@skateshop/db/discounts";
import {
  findCartGiftCard,
  getCartGiftCard,
  maskGiftCardCode,
  normalizeGiftCardCode,
} from "@skateshop/db/gift-cards";
import { consumeRateLimit } from "@skateshop/db/rate-limits";
import { listShippingRates } from "@skateshop/db/shipping";
import { optOutOfCartReminders } from "@skateshop/db/store-alerts";
import { refresh } from "next/cache";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";

import { resolveActionStorefront } from "@/lib/action-storefront";
import { prepareBuyerCustomer } from "@/lib/buyer-checkout";
import { getSignedInBuyer } from "@/lib/buyer-session";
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
  getGiftCardAmount,
  getGiftCardError,
  type GiftCardError,
  parseDiscountCode,
} from "@/lib/cart-discount";
import { maxCartEmailLength } from "@/lib/cart-limits";
import { getCheckoutSessionParams, isCheckoutPolicyKind } from "@/lib/checkout";
import { getDb } from "@/lib/db";
import { isDemoCheckoutBlocked } from "@/lib/demo-store";
import {
  getCalculatedTax,
  getTaxCalculationParams,
  isTaxLocationError,
  readShippingAddress,
} from "@/lib/gift-card-tax";
import { getTranslator } from "@/lib/i18n";
import {
  checkoutLimit,
  discountCodeLimit,
  getClientIp,
} from "@/lib/rate-limit";
import { getStorePolicyPages, pagePath } from "@/lib/storefront";
import { getStripe, isStripeLiveMode } from "@/lib/stripe";
import { loadCheckoutLogoFile } from "@/lib/stripe-branding";
import { defaultTaxCode } from "@/lib/tax";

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
    | "discountMinimum"
    | GiftCardError
    | "giftCardChanged"
    | "addressRequired"
    | "addressInvalid";
}

export type DiscountCodeState = {
  error: DiscountCodeError | GiftCardError | "busy" | "network";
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

export async function addToCart(
  _state: AddToCartState | null,
  formData: FormData,
): Promise<AddToCartState> {
  const variantId = getField(formData, "variantId").toLowerCase();
  if (!isVariantId(variantId)) return { error: "unavailable" };

  const resolved = await resolveActionStorefront(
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
  const resolved = await resolveActionStorefront(slug, localeSegment);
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
  const resolved = await resolveActionStorefront(slug, localeSegment);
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
  const resolved = await resolveActionStorefront(slug, localeSegment);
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

  const value = getField(formData, "discountCode");
  const giftCardCode = normalizeGiftCardCode(value);
  const giftCard = giftCardCode
    ? await findCartGiftCard(db, store.id, giftCardCode, cart.checkout?.orderId)
    : undefined;
  if (giftCard) {
    const error = getGiftCardError(giftCard, store.currency);
    if (error) return { error, at: Date.now() };
    await writeCart(store.id, {
      ...cart,
      discountCodeId: null,
      giftCardId: giftCard.id,
    });
    return null;
  }

  const code = parseDiscountCode(value);
  const found = code
    ? await findCartDiscountCode(db, store.id, code)
    : undefined;
  const error = getDiscountCodeError(found, new Date());
  if (error || !found) return { error: error ?? "unknown", at: Date.now() };

  await writeCart(store.id, {
    ...cart,
    discountCodeId: found.id,
    giftCardId: null,
  });
  return null;
}

export async function removeDiscountCode(slug: string, localeSegment: string) {
  const resolved = await resolveActionStorefront(slug, localeSegment);
  if (!resolved) return;
  const { store } = resolved.storefront;
  const cart = await readCart(store.id);
  await writeCart(store.id, {
    ...cart,
    discountCodeId: null,
    giftCardId: null,
  });
}

export async function checkoutCart(
  slug: string,
  localeSegment: string,
  _state: CheckoutState | null,
  formData: FormData,
): Promise<CheckoutState> {
  const resolved = await resolveActionStorefront(slug, localeSegment);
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

  let giftCard: {
    id: string;
    balance: number;
    amount: number;
    code: string;
  } | null = null;
  const giftCardId =
    cart.giftCardId && getField(formData, "giftCardId") === cart.giftCardId
      ? cart.giftCardId
      : null;
  if (giftCardId) {
    const card = await getCartGiftCard(db, store.id, giftCardId);
    const error = card ? getGiftCardError(card, store.currency) : "unknown";
    if (error || !card) {
      await writeCart(store.id, { ...cart, giftCardId: null });
      return {
        error: error === "unknown" || !error ? "discountUnknown" : error,
      };
    }
    giftCard = {
      id: card.id,
      balance: card.balance,
      code: card.code,
      amount: getGiftCardAmount(
        card.balance,
        lines.map((line) => ({
          unitPrice: line.variant.price,
          quantity: line.quantity,
        })),
      ),
    };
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
  const storeRates = await listShippingRates(db, store.id, storefront.locale);
  const stripe = getStripe();

  const shippingAddress =
    giftCard && store.isTaxEnabled
      ? readShippingAddress(formData, store.country)
      : null;
  const shippingRate =
    storeRates.find(
      (rate) => rate.id === getField(formData, "shippingRateId"),
    ) ?? null;
  if (giftCard && store.isTaxEnabled) {
    if (!shippingAddress || (storeRates.length > 0 && !shippingRate)) {
      await writeCart(store.id, cart);
      refresh();
      return { error: "addressRequired" };
    }
  }
  const shippingRates =
    shippingAddress && shippingRate ? [shippingRate] : storeRates;
  const taxCode = store.taxCode ?? defaultTaxCode;
  let taxCalculation: OrderTaxCalculation | null = null;
  if (giftCard && shippingAddress) {
    try {
      const calculation = await stripe.tax.calculations.create(
        getTaxCalculationParams({
          currency: store.currency,
          taxCode,
          items,
          shippingAmount: shippingRate?.amount ?? null,
          address: shippingAddress,
        }),
        { stripeAccount },
      );
      const { id } = calculation;
      if (!id)
        throw new Error("Stripe returned a tax calculation without an ID");
      taxCalculation = getCalculatedTax({ ...calculation, id }, store.currency);
    } catch (error) {
      await writeCart(store.id, cart);
      if (isTaxLocationError(error)) return { error: "addressInvalid" };
      console.error("Could not work out tax for a gift card order", error);
      return { error: "failed" };
    }
    giftCard = {
      ...giftCard,
      amount: getGiftCardAmount(
        giftCard.balance,
        lines.map((line) => ({
          unitPrice: line.variant.price,
          quantity: line.quantity,
        })),
        taxCalculation?.isAdded ? taxCalculation.itemsAmount : 0,
      ),
    };
  }
  const [logoFile, policyPages, customerId] = await Promise.all([
    loadCheckoutLogoFile(stripeAccount, storefront.store.logo),
    getStorePolicyPages(storefront.store, storefront.locale),
    getBuyerCustomerId(store.id, stripeAccount, formData),
  ]);

  let couponId: string | null = null;
  if (giftCard) {
    try {
      const coupon = await stripe.coupons.create(
        {
          amount_off: giftCard.amount,
          currency: store.currency,
          duration: "once",
          max_redemptions: 1,
          name: getTranslator(storefront.locale)("cart.giftCardCoupon", {
            code: maskGiftCardCode(giftCard.code),
          }),
          metadata: { giftCardId: giftCard.id, orderId },
        },
        { stripeAccount, idempotencyKey: `gift-card-coupon-${orderId}` },
      );
      couponId = coupon.id;
    } catch (error) {
      console.error("Could not create a Stripe coupon for a gift card", error);
      await writeCart(store.id, cart);
      return { error: "failed" };
    }
  }
  const deleteCoupon = async () => {
    if (!couponId) return;
    await stripe.coupons
      .del(couponId, {}, { stripeAccount })
      .catch((error: unknown) => {
        console.error("Could not delete a gift card coupon", error);
      });
  };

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
        couponId,
        customerEmail: email,
        customerId,
        tax: store.isTaxEnabled ? { taxCode } : null,
        taxCalculation: taxCalculation && {
          id: taxCalculation.calculationId,
          addedAmount: taxCalculation.isAdded ? taxCalculation.amount : 0,
          label: getTranslator(storefront.locale)("checkout.tax"),
        },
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
    await deleteCoupon();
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
    giftCard: giftCard && { id: giftCard.id, amount: giftCard.amount },
    shippingAddress,
    tax: taxCalculation,
  });
  if (!isReserved || !session.url) {
    await stripe.checkout.sessions
      .expire(session.id, {}, { stripeAccount })
      .catch((error: unknown) => {
        console.error("Could not expire a Stripe Checkout Session", error);
      });
    await deleteCoupon();
    if (isReserved) return { error: "failed" };
    refresh();
    if (giftCard) {
      const card = await getCartGiftCard(db, store.id, giftCard.id);
      if (!card || card.balance < giftCard.amount) {
        return { error: "giftCardChanged" };
      }
    }
    return { error: "soldOut" };
  }

  await writeCart(store.id, {
    ...cart,
    checkout: { sessionId: session.id, orderId },
  });
  redirect(session.url);
}

async function getBuyerCustomerId(
  storeId: string,
  stripeAccount: string,
  formData: FormData,
) {
  const buyer = await getSignedInBuyer(storeId);
  if (!buyer) return null;
  const addressId = getField(formData, "addressId");
  try {
    const address = isVariantId(addressId)
      ? await getBuyerAddress(await getDb(), storeId, buyer.id, addressId)
      : null;
    return await prepareBuyerCustomer(storeId, stripeAccount, buyer, address);
  } catch (error) {
    console.error("Could not prepare a buyer's Stripe customer", error);
    return null;
  }
}

export type BuyAgainState = {
  error: "soldOut" | "full" | "unavailable";
  at: number;
};

const statusTokenPattern = /^[0-9a-f]{64}$/;

export async function buyAgain(
  slug: string,
  localeSegment: string,
  statusToken: string,
): Promise<BuyAgainState> {
  const at = Date.now();
  if (!statusTokenPattern.test(statusToken)) {
    return { error: "unavailable", at };
  }
  const resolved = await resolveActionStorefront(slug, localeSegment);
  if (!resolved) return { error: "unavailable", at };
  const { storefront } = resolved;
  const { store } = storefront;

  const orderLines = await listOrderLinesByStatusToken(
    await getDb(),
    store.id,
    statusToken,
  );
  if (orderLines.length === 0) return { error: "unavailable", at };

  const cart = await readCart(store.id);
  const variants = await listCartVariants(
    storefront,
    cart,
    orderLines.flatMap((line) => (line.variantId ? [line.variantId] : [])),
  );
  let { lines } = cart;
  for (const orderLine of orderLines) {
    const variant = variants.find((item) => item.id === orderLine.variantId);
    if (!variant) continue;
    const inCart =
      lines.find((line) => line.variantId === variant.id)?.quantity ?? 0;
    const quantity = Math.min(
      inCart + orderLine.quantity,
      variant.inventory,
      store.lineQuantityLimit,
    );
    if (quantity > inCart) lines = setCartLine(lines, variant.id, quantity);
  }
  if (lines === cart.lines) {
    if (variants.length === 0) return { error: "unavailable", at };
    const inStock = variants.filter((variant) => variant.inventory > 0);
    if (inStock.length === 0) return { error: "soldOut", at };
    const isInCart = inStock.every((variant) =>
      lines.some((line) => line.variantId === variant.id),
    );
    if (!isInCart) return { error: "full", at };
    redirect(storefront.href("/cart"));
  }

  await writeCart(store.id, { ...cart, lines });
  redirect(storefront.href("/cart"));
}

export async function clearCheckedOutCart(
  slug: string,
  localeSegment: string,
  sessionId: string,
) {
  const resolved = await resolveActionStorefront(slug, localeSegment);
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
  const resolved = await resolveActionStorefront(slug, localeSegment);
  if (!resolved) return { status: "invalid" };
  const isStopped = await optOutOfCartReminders(
    await getDb(),
    resolved.storefront.store.id,
    token,
  );
  return { status: isStopped ? "done" : "invalid" };
}
