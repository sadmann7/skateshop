import type { CheckoutItem } from "@skateshop/db/checkout";
import type { ShippingAddress } from "@skateshop/db/schema";
import type Stripe from "stripe";

import type { Locale } from "@/lib/locales";

import {
  getAccentEdges,
  hasStoreAccent,
  normalizeHexColor,
} from "./store-branding.ts";
import { getTaxBehavior, shippingTaxCode } from "./tax.ts";

const checkoutLocales: Partial<
  Record<Locale, Stripe.Checkout.SessionCreateParams.Locale>
> = { de: "de", en: "en", es: "es" };

export const checkoutExpiresInSeconds = 31 * 60;

export interface CheckoutBranding {
  name: string;
  logoFile: string | null;
  accentColor: string | null;
  colorMode: "system" | "light" | "dark";
}

const checkoutBackgrounds = { light: "#FAFAFA", dark: "#0A0A0A" };
// Checkout draws the pay button with no edge, so an accent this close to the background hides it.
const minCheckoutButtonContrast = 1.3;

export function getCheckoutBranding(
  store: CheckoutBranding,
): Stripe.Checkout.SessionCreateParams.BrandingSettings {
  const name = store.name.trim();
  const ground = store.colorMode === "dark" ? "dark" : "light";
  const accent =
    store.accentColor && hasStoreAccent(store.accentColor)
      ? normalizeHexColor(store.accentColor)
      : null;
  const edges = accent ? getAccentEdges(accent) : null;
  const edge = ground === "dark" ? edges?.onDark : edges?.onLight;
  const button =
    accent && (edge ?? Infinity) >= minCheckoutButtonContrast ? accent : null;
  return {
    ...(name ? { display_name: name } : {}),
    ...(store.logoFile ? { logo: { type: "file", file: store.logoFile } } : {}),
    ...(button ? { button_color: button } : {}),
    ...(store.logoFile || accent
      ? { background_color: checkoutBackgrounds[ground] }
      : {}),
  };
}

export function getCheckoutSessionParams(checkout: {
  orderId: string;
  currency: string;
  country: string;
  locale: Locale;
  notice?: string;
  branding?: CheckoutBranding;
  items: CheckoutItem[];
  shippingRates: { name: string; amount: number }[];
  allowPromotionCodes: boolean;
  askMarketingConsent?: boolean;
  tax: { taxCode: string } | null;
  successUrl: string;
  cancelUrl: string;
  now: Date;
}): Stripe.Checkout.SessionCreateParams {
  const { tax } = checkout;
  const taxBehavior = tax ? getTaxBehavior(checkout.currency) : undefined;
  const branding = checkout.branding
    ? getCheckoutBranding(checkout.branding)
    : {};
  return {
    mode: "payment",
    client_reference_id: checkout.orderId,
    metadata: { orderId: checkout.orderId },
    line_items: checkout.items.map((item) => ({
      quantity: item.quantity,
      price_data: {
        currency: checkout.currency,
        unit_amount: item.unitPrice,
        ...(taxBehavior ? { tax_behavior: taxBehavior } : {}),
        product_data: {
          name: item.productName,
          description: item.variantName,
          metadata: { variantId: item.variantId },
          ...(tax ? { tax_code: tax.taxCode } : {}),
        },
      },
    })),
    ...(checkout.askMarketingConsent
      ? { consent_collection: { promotions: "auto" } }
      : {}),
    shipping_address_collection: {
      allowed_countries: [checkout.country.toUpperCase()],
    },
    ...(checkout.shippingRates.length > 0
      ? {
          shipping_options: checkout.shippingRates.map((rate) => ({
            shipping_rate_data: {
              type: "fixed_amount",
              display_name: rate.name,
              fixed_amount: {
                amount: rate.amount,
                currency: checkout.currency,
              },
              ...(taxBehavior
                ? { tax_behavior: taxBehavior, tax_code: shippingTaxCode }
                : {}),
            },
          })),
        }
      : {}),
    ...(checkout.allowPromotionCodes ? { allow_promotion_codes: true } : {}),
    ...(tax ? { automatic_tax: { enabled: true } } : {}),
    locale: checkoutLocales[checkout.locale] ?? "auto",
    ...(checkout.notice
      ? { custom_text: { submit: { message: checkout.notice } } }
      : {}),
    ...(Object.keys(branding).length > 0
      ? { branding_settings: branding }
      : {}),
    expires_at:
      Math.floor(checkout.now.getTime() / 1000) + checkoutExpiresInSeconds,
    success_url: `${checkout.successUrl}?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: checkout.cancelUrl,
  };
}

export type CheckoutOutcome = "paid" | "canceled" | "pending";

export function getCheckoutOutcome(
  session: Pick<Stripe.Checkout.Session, "status" | "payment_status">,
): CheckoutOutcome {
  if (session.status === "expired") return "canceled";
  if (
    session.status === "complete" &&
    (session.payment_status === "paid" ||
      session.payment_status === "no_payment_required")
  ) {
    return "paid";
  }
  return "pending";
}

// Stripe asks for marketing consent only for US merchants, and an expired session keeps the buyer's email only once they opt in.
export function canRemindAbandonedCarts(store: {
  country: string;
  hasAbandonedCartReminders: boolean;
}) {
  return store.hasAbandonedCartReminders && store.country === "us";
}

// Stripe refuses the consent field until the account accepts its terms for promotional emails in the Dashboard.
export function isMarketingConsentError(error: unknown) {
  return (
    error instanceof Error &&
    "type" in error &&
    error.type === "StripeInvalidRequestError" &&
    (("param" in error &&
      typeof error.param === "string" &&
      error.param.startsWith("consent_collection")) ||
      error.message.includes("consent_collection"))
  );
}

// A session the store expires itself, when the buyer starts checkout again or the store changes, ends before its `expires_at`.
export function getAbandonedCartEmail(
  session: Pick<
    Stripe.Checkout.Session,
    "status" | "expires_at" | "customer_details" | "consent"
  >,
  now = Date.now(),
) {
  if (session.status !== "expired") return null;
  if (session.expires_at * 1000 > now) return null;
  if (session.consent?.promotions !== "opt_in") return null;
  return session.customer_details?.email ?? null;
}

export function getShippingAddress(
  session: Pick<Stripe.Checkout.Session, "collected_information">,
): ShippingAddress | null {
  const shipping = session.collected_information?.shipping_details;
  if (!shipping) return null;

  const { address } = shipping;
  return {
    name: shipping.name,
    line1: address.line1 ?? "",
    ...(address.line2 ? { line2: address.line2 } : {}),
    city: address.city ?? "",
    ...(address.state ? { state: address.state } : {}),
    postalCode: address.postal_code ?? "",
    country: address.country ?? "",
  };
}

export function getShippingCost(
  session: Pick<Stripe.Checkout.Session, "currency" | "shipping_cost">,
) {
  const cost = session.shipping_cost;
  if (!cost) return { total: 0, rateName: null };
  const rate = cost.shipping_rate;
  const isTaxAdded =
    session.currency !== null &&
    getTaxBehavior(session.currency) === "exclusive";
  return {
    // The order's tax total already counts tax added to shipping.
    total: isTaxAdded ? cost.amount_total - cost.amount_tax : cost.amount_total,
    rateName: rate && typeof rate !== "string" ? rate.display_name : null,
  };
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getDiscountCodeId(
  promotionCode: string | Stripe.PromotionCode | null | undefined,
) {
  if (!promotionCode || typeof promotionCode === "string") return null;
  const id = promotionCode.metadata?.discountCodeId;
  return id && uuidPattern.test(id) ? id : null;
}

export function getSessionDiscount(
  session: Pick<Stripe.Checkout.Session, "discounts" | "total_details">,
) {
  const amount = session.total_details?.amount_discount ?? 0;
  if (amount === 0) return null;
  const promotionCode = session.discounts?.find(
    (discount) => discount.promotion_code,
  )?.promotion_code;
  return {
    code:
      promotionCode && typeof promotionCode !== "string"
        ? promotionCode.code
        : null,
    discountCodeId: getDiscountCodeId(promotionCode),
    amount,
  };
}

export function getPaymentIntentId(
  session: Pick<Stripe.Checkout.Session, "payment_intent">,
) {
  const intent = session.payment_intent;
  if (!intent) return null;
  return typeof intent === "string" ? intent : intent.id;
}

const goneErrorCodes = new Set(["account_invalid", "resource_missing"]);

export function isGoneStripeError(error: unknown) {
  return (
    error instanceof Error &&
    "code" in error &&
    typeof error.code === "string" &&
    goneErrorCodes.has(error.code)
  );
}
