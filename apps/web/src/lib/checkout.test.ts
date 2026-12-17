import type Stripe from "stripe";

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  checkoutExpiresInSeconds,
  getCheckoutBranding,
  getCheckoutOutcome,
  getCheckoutPolicyText,
  getCheckoutSessionParams,
  getPaymentIntentId,
  getSessionDiscount,
  getShippingAddress,
  getShippingCost,
  hasCheckoutSessionRunOut,
  isGoneStripeError,
} from "./checkout.ts";

const now = new Date("2026-12-05T12:00:00Z");

function params(
  locale: "en" | "es" | "ar",
  shippingRates: {
    name: string;
    amount: number;
    kind: "delivery" | "pickup";
  }[] = [],
  options: {
    promotionCode?: string;
    currency?: string;
    taxCode?: string;
  } = {},
) {
  return getCheckoutSessionParams({
    orderId: "order_1",
    currency: options.currency ?? "aed",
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
    shippingRates,
    promotionCode: options.promotionCode,
    tax: options.taxCode ? { taxCode: options.taxCode } : null,
    successUrl: "https://rayo.skateshop.dev/checkout",
    cancelUrl: "https://rayo.skateshop.dev/rayo-deck",
    now,
  });
}

describe("getCheckoutSessionParams", () => {
  test("shows a notice above the pay button only when given one", () => {
    assert.equal(params("en").custom_text, undefined);
    const session = getCheckoutSessionParams({
      orderId: "order_1",
      currency: "aed",
      country: "ae",
      locale: "en",
      notice: "Demo store.",
      items: [],
      shippingRates: [],
      tax: null,
      successUrl: "https://rayo.skateshop.dev/checkout",
      cancelUrl: "https://rayo.skateshop.dev/cart",
      now,
    });
    assert.deepEqual(session.custom_text, {
      submit: { message: "Demo store." },
    });
  });

  test("links the store's policies under the pay button next to a notice", () => {
    const session = getCheckoutSessionParams({
      orderId: "order_1",
      currency: "usd",
      country: "us",
      locale: "en",
      notice: "Demo store.",
      policyLinks: [
        {
          label: "Terms of service",
          url: "https://kickflip.skateshop.dev/pages/terms",
        },
        {
          label: "Privacy policy",
          url: "https://kickflip.skateshop.dev/pages/privacy",
        },
      ],
      items: [],
      shippingRates: [],
      tax: null,
      successUrl: "https://kickflip.skateshop.dev/checkout",
      cancelUrl: "https://kickflip.skateshop.dev/cart",
      now,
    });
    assert.deepEqual(session.custom_text, {
      submit: { message: "Demo store." },
      after_submit: {
        message:
          "[Terms of service](https://kickflip.skateshop.dev/pages/terms) · [Privacy policy](https://kickflip.skateshop.dev/pages/privacy)",
      },
    });
    assert.equal(session.consent_collection, undefined);
  });

  test("sends no custom text for a store without policy pages", () => {
    const session = getCheckoutSessionParams({
      orderId: "order_1",
      currency: "usd",
      country: "us",
      locale: "en",
      policyLinks: [],
      items: [],
      shippingRates: [],
      tax: null,
      successUrl: "https://kickflip.skateshop.dev/checkout",
      cancelUrl: "https://kickflip.skateshop.dev/cart",
      now,
    });
    assert.equal(session.custom_text, undefined);
  });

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

  test("offers the store's shipping rates in its currency, or none", () => {
    assert.equal(params("en").shipping_options, undefined);
    const options = params("en", [
      { name: "Standard", amount: 2500, kind: "delivery" },
      { name: "Express", amount: 6000, kind: "delivery" },
    ]).shipping_options;
    assert.deepEqual(
      options?.map((option) => option.shipping_rate_data?.fixed_amount),
      [
        { amount: 2500, currency: "aed" },
        { amount: 6000, currency: "aed" },
      ],
    );
    assert.equal(options?.[1]?.shipping_rate_data?.display_name, "Express");
  });

  test("lists delivery before pickup, so Stripe doesn't preselect pickup", () => {
    const options = params("en", [
      { name: "Local pickup", amount: 0, kind: "pickup" },
      { name: "Standard", amount: 2500, kind: "delivery" },
      { name: "Express", amount: 6000, kind: "delivery" },
    ]).shipping_options;
    assert.deepEqual(
      options?.map((option) => option.shipping_rate_data?.display_name),
      ["Standard", "Express", "Local pickup"],
    );
  });

  test("lets Stripe pick a language it doesn't offer", () => {
    assert.equal(params("es").locale, "es");
    assert.equal(params("ar").locale, "auto");
  });

  test("applies the cart's code and never shows Stripe's code field", () => {
    assert.equal(params("en").discounts, undefined);
    const session = params("en", [], { promotionCode: "promo_123" });
    assert.deepEqual(session.discounts, [{ promotion_code: "promo_123" }]);
    assert.equal(session.allow_promotion_codes, undefined);
  });

  test("leaves tax out entirely while the store has it off", () => {
    const session = params("en", [
      { name: "Standard", amount: 1500, kind: "delivery" },
    ]);
    assert.equal(session.automatic_tax, undefined);
    assert.equal(session.line_items?.[0]?.price_data?.tax_behavior, undefined);
    assert.equal(
      session.line_items?.[0]?.price_data?.product_data?.tax_code,
      undefined,
    );
    assert.equal(
      session.shipping_options?.[0]?.shipping_rate_data?.tax_code,
      undefined,
    );
  });

  test("has Stripe work out tax with the store's code when it's on", () => {
    const session = params(
      "en",
      [{ name: "Standard", amount: 1500, kind: "delivery" }],
      {
        currency: "usd",
        taxCode: "txcd_30071000",
      },
    );
    assert.deepEqual(session.automatic_tax, { enabled: true });
    const price = session.line_items?.[0]?.price_data;
    assert.equal(price?.tax_behavior, "exclusive");
    assert.equal(price?.product_data?.tax_code, "txcd_30071000");
    assert.deepEqual(
      {
        behavior:
          session.shipping_options?.[0]?.shipping_rate_data?.tax_behavior,
        code: session.shipping_options?.[0]?.shipping_rate_data?.tax_code,
      },
      { behavior: "exclusive", code: "txcd_92010001" },
    );
  });

  test("keeps tax inside the price outside USD and CAD", () => {
    const price = params("en", [], { taxCode: "txcd_99999999" }).line_items?.[0]
      ?.price_data;
    assert.equal(price?.tax_behavior, "inclusive");
  });
});

describe("getSessionDiscount", () => {
  test("ignores a code id that isn't one", () => {
    assert.equal(
      getSessionDiscount({
        discounts: [
          {
            coupon: "coupon_1",
            promotion_code: {
              code: "MADEINSTRIPE",
              metadata: { discountCodeId: "1; drop table" },
            } as unknown as Stripe.PromotionCode,
          },
        ],
        total_details: {
          amount_discount: 100,
          amount_shipping: 0,
          amount_tax: 0,
        },
      })?.discountCodeId,
      null,
    );
  });

  test("reads the code and amount the buyer saved, or none", () => {
    const totals = { amount_discount: 0, amount_shipping: 0, amount_tax: 0 };
    assert.equal(
      getSessionDiscount({ discounts: [], total_details: totals }),
      null,
    );
    assert.deepEqual(
      getSessionDiscount({
        discounts: [
          {
            coupon: "coupon_1",
            promotion_code: {
              id: "promo_1",
              code: "SPRING20",
              metadata: {
                discountCodeId: "7f1c1b9e-3c3a-4b6e-9a5e-2d4f0c8b1a11",
              },
            } as unknown as Stripe.PromotionCode,
          },
        ],
        total_details: { ...totals, amount_discount: 9000 },
      }),
      {
        code: "SPRING20",
        discountCodeId: "7f1c1b9e-3c3a-4b6e-9a5e-2d4f0c8b1a11",
        amount: 9000,
      },
    );
    assert.deepEqual(
      getSessionDiscount({
        discounts: [{ coupon: "coupon_1", promotion_code: "promo_1" }],
        total_details: { ...totals, amount_discount: 500 },
      }),
      { code: null, discountCodeId: null, amount: 500 },
    );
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

describe("getShippingCost", () => {
  test("reads the chosen rate, or no shipping", () => {
    assert.deepEqual(
      getShippingCost({ currency: "usd", shipping_cost: null }),
      { total: 0, rateName: null },
    );
    const cost = getShippingCost({
      currency: "usd",
      shipping_cost: {
        amount_subtotal: 2500,
        amount_tax: 0,
        amount_total: 2500,
        shipping_rate: { display_name: "Standard" } as Stripe.ShippingRate,
      },
    });
    assert.deepEqual(cost, { total: 2500, rateName: "Standard" });
  });

  test("leaves out tax added on top, which the order's tax total counts", () => {
    const shipping_cost = {
      amount_subtotal: 1000,
      amount_tax: 89,
      amount_total: 1089,
      shipping_rate: null,
    };
    assert.equal(
      getShippingCost({ currency: "usd", shipping_cost }).total,
      1000,
    );
    assert.equal(
      getShippingCost({
        currency: "eur",
        shipping_cost: { ...shipping_cost, amount_total: 1000 },
      }).total,
      1000,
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

describe("hasCheckoutSessionRunOut", () => {
  const expiresAt = Date.parse("2026-12-05T12:31:00Z") / 1000;
  const session = { status: "expired" as const, expires_at: expiresAt };

  test("is true once an expired session passed its own expiry time", () => {
    assert.equal(hasCheckoutSessionRunOut(session, expiresAt * 1000), true);
    assert.equal(
      hasCheckoutSessionRunOut(session, expiresAt * 1000 + 5000),
      true,
    );
  });

  test("is false for sessions the store expired early and open ones", () => {
    assert.equal(
      hasCheckoutSessionRunOut(session, expiresAt * 1000 - 60_000),
      false,
    );
    assert.equal(
      hasCheckoutSessionRunOut(
        { ...session, status: "open" },
        expiresAt * 1000 + 5000,
      ),
      false,
    );
  });
});

describe("customer email", () => {
  test("passes the cart's email to Checkout only when the buyer gave one", () => {
    assert.equal(params("en").customer_email, undefined);
    assert.equal(params("en").consent_collection, undefined);
    const session = getCheckoutSessionParams({
      orderId: "order_1",
      currency: "eur",
      country: "de",
      locale: "en",
      items: [],
      shippingRates: [],
      customerEmail: "late@example.com",
      tax: null,
      successUrl: "https://kickflip.skateshop.dev/checkout",
      cancelUrl: "https://kickflip.skateshop.dev/cart",
      now,
    });
    assert.equal(session.customer_email, "late@example.com");
    assert.equal(session.consent_collection, undefined);
  });

  test("hands a signed-in buyer's customer to Checkout instead of the email", () => {
    const base = {
      orderId: "order_1",
      currency: "eur",
      country: "de",
      locale: "en" as const,
      items: [],
      shippingRates: [],
      customerEmail: "typed@example.com",
      customerId: "cus_1",
      successUrl: "https://kickflip.skateshop.dev/checkout",
      cancelUrl: "https://kickflip.skateshop.dev/cart",
      now,
    };
    const session = getCheckoutSessionParams({
      ...base,
      tax: { taxCode: "txcd_99999999" },
    });
    assert.equal(session.customer, "cus_1");
    assert.equal(session.customer_email, undefined);
    assert.deepEqual(session.customer_update, { shipping: "auto" });

    const giftCardTaxed = getCheckoutSessionParams({
      ...base,
      tax: { taxCode: "txcd_99999999" },
      taxCalculation: { id: "taxcalc_1", addedAmount: 0, label: "Tax" },
    });
    assert.equal(giftCardTaxed.customer, "cus_1");
    assert.equal(giftCardTaxed.customer_update, undefined);
  });
});

describe("getCheckoutBranding", () => {
  test("shows the store's name, logo and accent on Checkout", () => {
    const session = getCheckoutSessionParams({
      orderId: "order_1",
      currency: "usd",
      country: "us",
      locale: "en",
      branding: {
        name: "Rayo",
        logoFile: "file_logo",
        accentColor: "#1d4ed8",
        colorMode: "system",
      },
      items: [],
      shippingRates: [],
      tax: null,
      successUrl: "https://rayo.skateshop.dev/checkout",
      cancelUrl: "https://rayo.skateshop.dev/cart",
      now,
    });
    assert.deepEqual(session.branding_settings, {
      display_name: "Rayo",
      logo: { type: "file", file: "file_logo" },
      button_color: "#1D4ED8",
      background_color: "#FAFAFA",
    });
  });

  test("leaves Stripe's branding alone when the store sets none", () => {
    assert.equal(params("en").branding_settings, undefined);
    assert.deepEqual(
      getCheckoutBranding({
        name: "  ",
        logoFile: null,
        accentColor: null,
        colorMode: "dark",
      }),
      {},
    );
  });

  test("matches the background to a dark store", () => {
    assert.equal(
      getCheckoutBranding({
        name: "Rayo",
        logoFile: "file_logo",
        accentColor: null,
        colorMode: "dark",
      }).background_color,
      "#0A0A0A",
    );
  });

  test("skips an accent the pay button would vanish into", () => {
    for (const [accentColor, colorMode] of [
      ["#18181B", "dark"],
      ["#FFEE88", "light"],
    ] as const) {
      assert.equal(
        getCheckoutBranding({
          name: "Rayo",
          logoFile: null,
          accentColor,
          colorMode,
        }).button_color,
        undefined,
      );
    }
    assert.equal(
      getCheckoutBranding({
        name: "Rayo",
        logoFile: null,
        accentColor: "#FFC800",
        colorMode: "light",
      }).button_color,
      "#FFC800",
    );
  });

  test("skips an accent Stripe's button text can't be read on", () => {
    assert.equal(
      getCheckoutBranding({
        name: "Rayo",
        logoFile: null,
        accentColor: "#FFEE88",
        colorMode: "dark",
      }).button_color,
      "#FFEE88",
    );
    assert.equal(
      getCheckoutBranding({
        name: "Rayo",
        logoFile: null,
        accentColor: "#777777",
        colorMode: "light",
      }).button_color,
      undefined,
    );
  });
});

describe("getCheckoutPolicyText", () => {
  test("escapes Markdown in titles and parentheses in URLs", () => {
    assert.equal(
      getCheckoutPolicyText([
        {
          label: "Terms [v2] *new*",
          url: "https://shop.test/pages/terms-(2026)",
        },
      ]),
      String.raw`[Terms \[v2\] \*new\*](https://shop.test/pages/terms-%282026%29)`,
    );
  });

  test("leaves out a link that would pass Stripe's 1200-character limit", () => {
    const longUrl = `https://shop.test/pages/${"a".repeat(1150)}`;
    assert.equal(
      getCheckoutPolicyText([
        { label: "Terms", url: "https://shop.test/pages/terms" },
        { label: "Privacy", url: longUrl },
        { label: "Refunds", url: "https://shop.test/pages/refunds" },
      ]),
      "[Terms](https://shop.test/pages/terms) · [Refunds](https://shop.test/pages/refunds)",
    );
    assert.equal(getCheckoutPolicyText([]), null);
  });
});

describe("getCheckoutSessionParams with tax worked out before checkout", () => {
  const base = {
    orderId: "order_1",
    currency: "usd",
    country: "us",
    locale: "en" as const,
    items: [
      {
        variantId: "variant_1",
        productName: "Grip Tape",
        variantName: "Black",
        unitPrice: 999,
        quantity: 2,
      },
    ],
    shippingRates: [
      { name: "Standard", amount: 500, kind: "delivery" as const },
    ],
    couponId: "coupon_1",
    tax: { taxCode: "txcd_99999999" },
    successUrl: "https://kickflip.skateshop.dev/checkout",
    cancelUrl: "https://kickflip.skateshop.dev/cart",
    now,
  };

  test("adds the tax as its own line and leaves Stripe Tax and the address step off", () => {
    const session = getCheckoutSessionParams({
      ...base,
      taxCalculation: { id: "taxcalc_1", addedAmount: 222, label: "Tax" },
    });
    assert.equal(session.automatic_tax, undefined);
    assert.equal(session.shipping_address_collection, undefined);
    assert.equal(session.metadata?.taxCalculationId, "taxcalc_1");
    assert.deepEqual(session.discounts, [{ coupon: "coupon_1" }]);
    const lines = session.line_items ?? [];
    assert.equal(lines.length, 2);
    assert.equal(lines[0]?.price_data?.tax_behavior, undefined);
    assert.deepEqual(lines[1], {
      quantity: 1,
      price_data: {
        currency: "usd",
        unit_amount: 222,
        product_data: { name: "Tax" },
      },
    });
  });

  test("adds no tax line when the tax is included in the prices", () => {
    const session = getCheckoutSessionParams({
      ...base,
      taxCalculation: { id: "taxcalc_1", addedAmount: 0, label: "Tax" },
    });
    assert.equal(session.line_items?.length, 1);
  });

  test("keeps Stripe Tax and the address step for every other order", () => {
    const session = getCheckoutSessionParams(base);
    assert.deepEqual(session.automatic_tax, { enabled: true });
    assert.deepEqual(session.shipping_address_collection, {
      allowed_countries: ["US"],
    });
    assert.equal(session.metadata?.taxCalculationId, undefined);
  });
});
