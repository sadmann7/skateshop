import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  getGiftCardSessionParams,
  giftCardTaxCode,
  parseGiftCardPurchase,
} from "./gift-card-checkout.ts";

const form = {
  amount: "5000",
  recipientEmail: " maya@example.com ",
  recipientName: "Maya",
  senderName: "",
  message: "Happy birthday!\r\nRide on.",
};

describe("parseGiftCardPurchase", () => {
  test("reads an offered amount and trims the details", () => {
    assert.deepEqual(parseGiftCardPurchase(form, [2500, 5000]), {
      purchase: {
        amount: 5000,
        recipientEmail: "maya@example.com",
        recipientName: "Maya",
        senderName: null,
        message: "Happy birthday!\nRide on.",
      },
    });
  });

  test("refuses an amount the store doesn't offer", () => {
    assert.deepEqual(parseGiftCardPurchase(form, [2500]), { error: "amount" });
    assert.deepEqual(
      parseGiftCardPurchase({ ...form, amount: "50.5" }, [5000]),
      { error: "amount" },
    );
  });

  test("needs a real recipient email and keeps text short", () => {
    assert.deepEqual(
      parseGiftCardPurchase({ ...form, recipientEmail: "maya" }, [5000]),
      { error: "recipientEmail" },
    );
    assert.deepEqual(
      parseGiftCardPurchase({ ...form, senderName: "x".repeat(81) }, [5000]),
      { error: "nameTooLong" },
    );
    assert.deepEqual(
      parseGiftCardPurchase({ ...form, message: "x".repeat(501) }, [5000]),
      { error: "messageTooLong" },
    );
  });
});

describe("getGiftCardSessionParams", () => {
  const base = {
    orderId: "order_1",
    currency: "usd",
    locale: "es" as const,
    amount: 5000,
    itemName: "Tarjeta de regalo",
    itemDescription: "Para Maya",
    isTaxEnabled: false,
    successUrl: "https://kickflip.example/checkout",
    cancelUrl: "https://kickflip.example/gift-cards",
    now: new Date("2026-01-01T00:00:00Z"),
  };

  test("charges one card without shipping or discounts", () => {
    const params = getGiftCardSessionParams(base);
    assert.equal(params.mode, "payment");
    assert.equal(params.locale, "es");
    assert.deepEqual(params.metadata, {
      orderId: "order_1",
      kind: "gift_card",
    });
    assert.equal(params.line_items?.[0]?.price_data?.unit_amount, 5000);
    assert.equal(params.shipping_address_collection, undefined);
    assert.equal(params.discounts, undefined);
    assert.equal(params.automatic_tax, undefined);
    assert.equal(
      params.success_url,
      "https://kickflip.example/checkout?session_id={CHECKOUT_SESSION_ID}",
    );
  });

  test("asks Stripe Tax to treat it as a gift card when tax is on", () => {
    const params = getGiftCardSessionParams({ ...base, isTaxEnabled: true });
    assert.deepEqual(params.automatic_tax, { enabled: true });
    const price = params.line_items?.[0]?.price_data;
    assert.equal(price?.tax_behavior, "exclusive");
    assert.equal(price?.product_data?.tax_code, giftCardTaxCode);
  });
});
