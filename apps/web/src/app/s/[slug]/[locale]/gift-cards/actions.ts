"use server";

import { getCheckoutStore } from "@skateshop/db/checkout";
import { reserveGiftCardOrder } from "@skateshop/db/gift-cards";
import { consumeRateLimit } from "@skateshop/db/rate-limits";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";

import { resolveActionStorefront } from "@/lib/action-storefront";
import { getDb } from "@/lib/db";
import { isDemoCheckoutBlocked } from "@/lib/demo-store";
import { formatPrice } from "@/lib/format";
import {
  getGiftCardSessionParams,
  type GiftCardPurchaseError,
  parseGiftCardPurchase,
} from "@/lib/gift-card-checkout";
import { getTranslator } from "@/lib/i18n";
import { checkoutLimit, getClientIp } from "@/lib/rate-limit";
import { getStripe, isStripeLiveMode } from "@/lib/stripe";
import { loadCheckoutLogoFile } from "@/lib/stripe-branding";

export interface GiftCardPurchaseState {
  error: GiftCardPurchaseError | "unavailable" | "demo" | "busy" | "failed";
}

function getField(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function buyGiftCard(
  slug: string,
  localeSegment: string,
  _state: GiftCardPurchaseState | null,
  formData: FormData,
): Promise<GiftCardPurchaseState> {
  const resolved = await resolveActionStorefront(slug, localeSegment);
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
  if (!store.hasGiftCards) return { error: "unavailable" };
  const stripeAccount = store.stripeAccountId;

  const parsed = parseGiftCardPurchase(
    {
      amount: getField(formData, "amount"),
      recipientEmail: getField(formData, "recipientEmail"),
      recipientName: getField(formData, "recipientName"),
      senderName: getField(formData, "senderName"),
      message: getField(formData, "message"),
    },
    store.giftCardAmounts,
  );
  if ("error" in parsed) return parsed;
  const { purchase } = parsed;

  const rateLimit = await consumeRateLimit(
    db,
    `checkout:${store.id}:${getClientIp(await headers())}`,
    checkoutLimit,
  );
  if (!rateLimit.isAllowed) return { error: "busy" };

  const t = getTranslator(storefront.locale);
  const orderId = randomUUID();
  const itemName = t("giftCards.itemName");
  const itemDescription = t("giftCards.itemDescription", {
    recipient: purchase.recipientName ?? purchase.recipientEmail,
  });
  const stripe = getStripe();
  const logoFile = await loadCheckoutLogoFile(
    stripeAccount,
    storefront.store.logo,
  );

  let session;
  try {
    session = await stripe.checkout.sessions.create(
      getGiftCardSessionParams({
        orderId,
        currency: store.currency,
        locale: storefront.locale,
        amount: purchase.amount,
        itemName,
        itemDescription,
        notice: store.isDemo ? t("demo.stripeNotice") : undefined,
        branding: {
          name: storefront.store.name,
          accentColor: storefront.store.accentColor,
          colorMode: storefront.store.colorMode,
          logoFile,
        },
        isTaxEnabled: store.isTaxEnabled,
        successUrl: new URL(storefront.href("/checkout"), origin).href,
        cancelUrl: new URL(
          `${storefront.href("/gift-cards")}?checkout=canceled`,
          origin,
        ).href,
        now: new Date(),
      }),
      { stripeAccount, idempotencyKey: `gift-card-${orderId}` },
    );
  } catch (error) {
    console.error("Could not create a gift card Checkout Session", error);
    return { error: "failed" };
  }

  const isReserved = await reserveGiftCardOrder(db, {
    id: orderId,
    storeId: store.id,
    stripeAccountId: stripeAccount,
    stripeCheckoutSessionId: session.id,
    locale: storefront.locale,
    currency: store.currency,
    amount: purchase.amount,
    itemName,
    itemDescription: formatPrice(
      purchase.amount,
      store.currency,
      storefront.locale,
    ),
    recipientEmail: purchase.recipientEmail,
    recipientName: purchase.recipientName,
    senderName: purchase.senderName,
    message: purchase.message,
  });
  if (!isReserved || !session.url) {
    await stripe.checkout.sessions
      .expire(session.id, {}, { stripeAccount })
      .catch((error: unknown) => {
        console.error("Could not expire a Stripe Checkout Session", error);
      });
    return { error: isReserved ? "failed" : "unavailable" };
  }

  redirect(session.url);
}
