import type Stripe from "stripe";

import * as z from "zod";

import type { Locale } from "./locales.ts";

import {
  type CheckoutBranding,
  checkoutExpiresInSeconds,
  getCheckoutBranding,
  getCheckoutLocale,
} from "./checkout.ts";
import { getTaxBehavior } from "./tax.ts";

/** Stripe Tax's code for a multi-purpose gift card bought and delivered electronically. */
export const giftCardTaxCode = "txcd_10502000";

export const maxGiftCardNameLength = 80;
export const maxGiftCardMessageLength = 500;

export type GiftCardPurchaseError =
  | "amount"
  | "recipientEmail"
  | "nameTooLong"
  | "messageTooLong";

export interface GiftCardPurchaseInput {
  amount: number;
  recipientEmail: string;
  recipientName: string | null;
  senderName: string | null;
  message: string | null;
}

const emailSchema = z.email().max(254);

function optionalText(value: string) {
  const text = value.replace(/\r\n?/g, "\n").trim();
  return text ? text : null;
}

/** Reads a gift card order from the form, accepting only an amount the store offers. */
export function parseGiftCardPurchase(
  form: {
    amount: string;
    recipientEmail: string;
    recipientName: string;
    senderName: string;
    message: string;
  },
  amounts: number[],
): { purchase: GiftCardPurchaseInput } | { error: GiftCardPurchaseError } {
  const amount = Number(form.amount);
  if (!Number.isSafeInteger(amount) || !amounts.includes(amount)) {
    return { error: "amount" };
  }
  const email = emailSchema.safeParse(form.recipientEmail.trim());
  if (!email.success) return { error: "recipientEmail" };

  const recipientName = optionalText(form.recipientName);
  const senderName = optionalText(form.senderName);
  if (
    (recipientName?.length ?? 0) > maxGiftCardNameLength ||
    (senderName?.length ?? 0) > maxGiftCardNameLength
  ) {
    return { error: "nameTooLong" };
  }
  const message = optionalText(form.message);
  if ((message?.length ?? 0) > maxGiftCardMessageLength) {
    return { error: "messageTooLong" };
  }

  return {
    purchase: {
      amount,
      recipientEmail: email.data,
      recipientName,
      senderName,
      message,
    },
  };
}

export function getGiftCardSessionParams(checkout: {
  orderId: string;
  currency: string;
  locale: Locale;
  amount: number;
  itemName: string;
  itemDescription: string;
  notice?: string;
  branding?: CheckoutBranding;
  isTaxEnabled: boolean;
  successUrl: string;
  cancelUrl: string;
  now: Date;
}): Stripe.Checkout.SessionCreateParams {
  const branding = checkout.branding
    ? getCheckoutBranding(checkout.branding)
    : {};
  return {
    mode: "payment",
    client_reference_id: checkout.orderId,
    metadata: { orderId: checkout.orderId, kind: "gift_card" },
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: checkout.currency,
          unit_amount: checkout.amount,
          ...(checkout.isTaxEnabled
            ? { tax_behavior: getTaxBehavior(checkout.currency) }
            : {}),
          product_data: {
            name: checkout.itemName,
            description: checkout.itemDescription,
            ...(checkout.isTaxEnabled ? { tax_code: giftCardTaxCode } : {}),
          },
        },
      },
    ],
    ...(checkout.isTaxEnabled ? { automatic_tax: { enabled: true } } : {}),
    locale: getCheckoutLocale(checkout.locale),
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
