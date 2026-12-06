import type { CheckoutItem } from "@skateshop/db/checkout";
import type { ShippingAddress } from "@skateshop/db/schema";
import type Stripe from "stripe";

import type { Locale } from "@/lib/locales";

const checkoutLocales: Partial<
  Record<Locale, Stripe.Checkout.SessionCreateParams.Locale>
> = { de: "de", en: "en", es: "es" };

export const checkoutExpiresInSeconds = 31 * 60;

export function getCheckoutSessionParams(checkout: {
  orderId: string;
  currency: string;
  country: string;
  locale: Locale;
  items: CheckoutItem[];
  successUrl: string;
  cancelUrl: string;
  now: Date;
}): Stripe.Checkout.SessionCreateParams {
  return {
    mode: "payment",
    client_reference_id: checkout.orderId,
    metadata: { orderId: checkout.orderId },
    line_items: checkout.items.map((item) => ({
      quantity: item.quantity,
      price_data: {
        currency: checkout.currency,
        unit_amount: item.unitPrice,
        product_data: {
          name: item.productName,
          description: item.variantName,
          metadata: { variantId: item.variantId },
        },
      },
    })),
    shipping_address_collection: {
      allowed_countries: [checkout.country.toUpperCase()],
    },
    locale: checkoutLocales[checkout.locale] ?? "auto",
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
