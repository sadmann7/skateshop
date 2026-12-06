import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  checkoutExpiresInSeconds,
  getCheckoutOutcome,
  getCheckoutSessionParams,
  getPaymentIntentId,
  getShippingAddress,
  isGoneStripeError,
} from "./checkout.ts";

const now = new Date("2026-12-05T12:00:00Z");

function params(locale: "en" | "es" | "ar") {
  return getCheckoutSessionParams({
    orderId: "order_1",
    currency: "aed",
    country: "ae",
    locale,
    items: [
      {
        variantId: "variant_1",
        productName: "Rayo Deck",
        variantName: "8.25",
        unitPrice: 22500,
        quantity: 2,
      },
    ],
    successUrl: "https://rayo.skateshop.dev/checkout",
    cancelUrl: "https://rayo.skateshop.dev/rayo-deck",
    now,
  });
}

describe("getCheckoutSessionParams", () => {
  test("charges the stored price in the store's currency", () => {
    const [lineItem] = params("en").line_items ?? [];
    assert.equal(lineItem?.quantity, 2);
    assert.equal(lineItem?.price_data?.currency, "aed");
    assert.equal(lineItem?.price_data?.unit_amount, 22500);
    assert.equal(
      lineItem?.price_data?.product_data?.metadata?.variantId,
      "variant_1",
    );
  });

  test("ties the session to the order and the store's country", () => {
    const session = params("en");
    assert.equal(session.client_reference_id, "order_1");
    assert.equal(session.metadata?.orderId, "order_1");
    assert.deepEqual(session.shipping_address_collection?.allowed_countries, [
      "AE",
    ]);
    assert.equal(
      session.success_url,
      "https://rayo.skateshop.dev/checkout?session_id={CHECKOUT_SESSION_ID}",
    );
    assert.equal(
      session.expires_at,
      now.getTime() / 1000 + checkoutExpiresInSeconds,
    );
  });

  test("lets Stripe pick a language it doesn't offer", () => {
    assert.equal(params("es").locale, "es");
    assert.equal(params("ar").locale, "auto");
  });
});

describe("getCheckoutOutcome", () => {
  test("pays only a complete, paid session", () => {
    assert.equal(
      getCheckoutOutcome({ status: "complete", payment_status: "paid" }),
      "paid",
    );
    assert.equal(
      getCheckoutOutcome({ status: "complete", payment_status: "unpaid" }),
      "pending",
    );
    assert.equal(
      getCheckoutOutcome({ status: "open", payment_status: "unpaid" }),
      "pending",
    );
    assert.equal(
      getCheckoutOutcome({ status: "expired", payment_status: "unpaid" }),
      "canceled",
    );
  });
});

describe("getShippingAddress", () => {
  test("keeps the parts Stripe collected", () => {
    const address = getShippingAddress({
      collected_information: {
        business_name: null,
        individual_name: null,
        shipping_details: {
          name: "Layla Haddad",
          address: {
            line1: "1 Marina Walk",
            line2: null,
            city: "Dubai",
            state: null,
            postal_code: null,
            country: "AE",
          },
        },
      },
    });
    assert.deepEqual(address, {
      name: "Layla Haddad",
      line1: "1 Marina Walk",
      city: "Dubai",
      postalCode: "",
      country: "AE",
    });
    assert.equal(getShippingAddress({ collected_information: null }), null);
  });
});

describe("getPaymentIntentId", () => {
  test("reads the id whether or not the intent is expanded", () => {
    assert.equal(getPaymentIntentId({ payment_intent: "pi_1" }), "pi_1");
    assert.equal(
      getPaymentIntentId({ payment_intent: { id: "pi_2" } as never }),
      "pi_2",
    );
    assert.equal(getPaymentIntentId({ payment_intent: null }), null);
  });
});

function stripeError(code: string) {
  return Object.assign(new Error(code), { code });
}

describe("isGoneStripeError", () => {
  test("treats a missing account or session as gone, and nothing else", () => {
    assert.equal(isGoneStripeError(stripeError("account_invalid")), true);
    assert.equal(isGoneStripeError(stripeError("resource_missing")), true);
    assert.equal(isGoneStripeError(stripeError("rate_limit")), false);
    assert.equal(isGoneStripeError(new Error("network")), false);
  });
});
