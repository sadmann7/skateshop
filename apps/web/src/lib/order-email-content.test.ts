import type { ClaimedOrderEmail } from "@skateshop/db/order-emails";

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

import {
  createEmailError,
  defaultEmailFrom,
  formatEmailFrom,
  getEmailErrorKind,
  getEmailFromAddress,
} from "./email.ts";
import {
  type EmailMessages,
  getOrderEmailContent,
  type OrderEmailKind,
  splitIsolates,
} from "./order-email-content.ts";

function readMessages(locale: string): EmailMessages["en"] {
  return JSON.parse(
    readFileSync(
      new URL(`../messages/${locale}.json`, import.meta.url),
      "utf8",
    ),
  );
}

const messages = {
  en: readMessages("en"),
  es: readMessages("es"),
  de: readMessages("de"),
  ar: readMessages("ar"),
} satisfies EmailMessages;

const options = {
  messages,
  siteUrl: new URL("https://skateshop.dev"),
  rootDomain: "skateshop.dev",
};

function claimed(
  overrides: Partial<Omit<ClaimedOrderEmail, "order" | "store">> & {
    order?: Partial<ClaimedOrderEmail["order"]>;
    store?: Partial<ClaimedOrderEmail["store"]>;
  } = {},
) {
  const { order, store, ...email } = overrides;
  return {
    id: "email_1",
    kind: "order_confirmation",
    amount: null,
    recipient: { email: "buyer@example.com", locale: "en" },
    ...email,
    store: {
      id: "store_1",
      name: "Rayo",
      slug: "rayo",
      logo: null,
      accentColor: "#1D4ED8",
      defaultLocale: "ar",
      verifiedDomain: null,
      ...store,
    },
    order: {
      id: "0c912054-7edc-46d0-b1fe-65e54c0f498a",
      email: "buyer@example.com",
      locale: "en",
      currency: "aed",
      subtotal: 45000,
      total: 47500,
      shippingTotal: 2500,
      shippingRateName: "Standard",
      discountCode: null,
      discountTotal: 0,
      taxTotal: 0,
      shippingAddress: {
        name: "Layla Haddad",
        line1: "12 Marina Walk",
        city: "Dubai",
        postalCode: "00000",
        country: "ae",
      },
      trackingNumber: null,
      refundedAmount: 0,
      statusToken:
        "5f2c000000000000000000000000000000000000000000000000000000000000",
      items: [
        {
          id: "item_1",
          productName: "Rayo Deck",
          variantName: "8.25",
          sku: null,
          unitPrice: 22500,
          quantity: 2,
          image: null,
        },
      ],
      ...order,
    },
  } as ClaimedOrderEmail & { kind: OrderEmailKind };
}

function isolated(text: string) {
  return splitIsolates(text)
    .filter((part) => part.isIsolated)
    .map((part) => part.value);
}

describe("getOrderEmailContent", () => {
  test("writes the buyer's confirmation in the language they checked out in", () => {
    const english = getOrderEmailContent(claimed(), options);
    assert.equal(english.locale, "en");
    assert.equal(english.direction, "ltr");
    assert.equal(english.subject, "Your Rayo order #0C912054");
    assert.equal(
      english.action.href,
      "https://rayo.skateshop.dev/orders/5f2c000000000000000000000000000000000000000000000000000000000000",
    );
    assert.equal(english.action.label, "View your order");

    const arabic = getOrderEmailContent(
      claimed({ recipient: { email: "buyer@example.com", locale: "ar" } }),
      options,
    );
    assert.equal(arabic.locale, "ar");
    assert.equal(arabic.direction, "rtl");
    assert.equal(
      arabic.subject,
      "طلبك \u2068#0C912054\u2069 من \u2068Rayo\u2069",
    );
    assert.equal(
      arabic.action.href,
      "https://rayo.skateshop.dev/orders/5f2c000000000000000000000000000000000000000000000000000000000000",
    );
    assert.match(arabic.totals.at(-1)?.value ?? "", /475\.00/);
  });

  test("marks each value in an Arabic sentence as one isolated part", () => {
    const owner = getOrderEmailContent(
      claimed({
        kind: "new_order",
        recipient: { email: "owner@example.com", locale: "ar" },
        order: {
          email: "buyer-ar+test@example.com",
          shippingAddress: null,
          shippingRateName: "Express (1-2 days)",
          discountCode: "SPRING-20",
          discountTotal: 1000,
        },
      }),
      options,
    );
    const [buyer, total] = isolated(owner.intro);
    assert.equal(buyer, "buyer-ar+test@example.com");
    assert.match(total ?? "", /^AED\s475\.00$/);
    assert.deepEqual(
      owner.totals.slice(1, 3).map((row) => isolated(row.label)),
      [["SPRING-20"], ["Express (1-2 days)"]],
    );
    assert.equal(
      splitIsolates(owner.intro)
        .map((part) => part.value)
        .join(""),
      owner.intro.replace(/[\u2068\u2069]/g, ""),
    );

    const english = getOrderEmailContent(claimed(), options);
    assert.deepEqual(isolated(english.intro), []);
  });

  test("lists the discount between the subtotal and the total", () => {
    const content = getOrderEmailContent(
      claimed({
        order: {
          subtotal: 45000,
          discountCode: "SPRING20",
          discountTotal: 9000,
          shippingTotal: 0,
          total: 36000,
        },
      }),
      options,
    );
    assert.deepEqual(
      content.totals.map((row) => row.label),
      ["Subtotal", "Discount · SPRING20", "Total"],
    );
    assert.match(content.totals[1]?.value ?? "", /^−.*90\.00/);
  });

  test("lists tax as added on top or as included, as the currency charges it", () => {
    const added = getOrderEmailContent(
      claimed({
        order: {
          currency: "usd",
          subtotal: 45000,
          shippingTotal: 0,
          taxTotal: 3600,
          total: 48600,
        },
      }),
      options,
    );
    assert.deepEqual(
      added.totals.map((row) => row.label),
      ["Subtotal", "Tax", "Total"],
    );
    const included = getOrderEmailContent(
      claimed({ order: { taxTotal: 2262 } }),
      options,
    );
    assert.deepEqual(
      included.totals.map((row) => row.label),
      ["Subtotal", "Shipping · Standard", "Tax included", "Total"],
    );
  });

  test("writes the city line the way the destination country does", () => {
    const us = getOrderEmailContent(
      claimed({
        order: {
          shippingAddress: {
            name: "Alex Rivera",
            line1: "185 Berry St",
            city: "San Francisco",
            state: "CA",
            postalCode: "94107",
            country: "us",
          },
        },
      }),
      options,
    );
    assert.ok(us.shipTo?.lines.includes("San Francisco, CA 94107"));

    const de = getOrderEmailContent(
      claimed({
        order: {
          shippingAddress: {
            name: "Jonas Weber",
            line1: "Torstraße 1",
            city: "Berlin",
            postalCode: "10119",
            country: "de",
          },
        },
      }),
      options,
    );
    assert.ok(de.shipTo?.lines.includes("10119 Berlin"));
  });

  test("falls back to English for a language without messages", () => {
    const content = getOrderEmailContent(
      claimed({ recipient: { email: "buyer@example.com", locale: "fr" } }),
      options,
    );
    assert.equal(content.locale, "en");
  });

  test("links the buyer to the store's verified domain", () => {
    const content = getOrderEmailContent(
      claimed({ store: { verifiedDomain: "rayo.example" } }),
      options,
    );
    assert.equal(
      content.action.href,
      "https://rayo.example/orders/5f2c000000000000000000000000000000000000000000000000000000000000",
    );
  });

  test("links the owner to the order in the dashboard", () => {
    const content = getOrderEmailContent(
      claimed({
        kind: "new_order",
        recipient: { email: "owner@example.com", locale: "ar" },
      }),
      options,
    );
    assert.equal(content.direction, "rtl");
    assert.equal(
      content.action.href,
      "https://skateshop.dev/dashboard/rayo/orders/0c912054-7edc-46d0-b1fe-65e54c0f498a",
    );
    assert.match(content.intro, /Layla Haddad/);
    assert.doesNotMatch(content.preview, /[\u2068\u2069]/);
    assert.match(content.intro, /منتجين/);
  });

  test("uses the store's accent only when text on it stays readable", () => {
    const blue = getOrderEmailContent(claimed(), options);
    assert.deepEqual(
      [blue.brand.accent, blue.brand.accentForeground],
      ["#1D4ED8", "#FFFFFF"],
    );

    const pale = getOrderEmailContent(
      claimed({ store: { accentColor: "#787878" } }),
      options,
    );
    assert.equal(pale.brand.accent, "#0A0A0A");
  });

  test("shows the tracking number once shipped", () => {
    const content = getOrderEmailContent(
      claimed({ kind: "order_shipped", order: { trackingNumber: "1Z999" } }),
      options,
    );
    assert.deepEqual(content.tracking, {
      label: "Tracking number",
      value: "1Z999",
    });
  });

  test("invites the buyer to review once shipped, and only then", () => {
    const shipped = getOrderEmailContent(
      claimed({ kind: "order_shipped" }),
      options,
    );
    assert.equal(shipped.review?.label, "Review your items");
    assert.equal(shipped.review?.href, `${shipped.action.href}#reviews`);

    for (const kind of ["order_confirmation", "new_order"] as const) {
      assert.equal(
        getOrderEmailContent(claimed({ kind }), options).review,
        null,
      );
    }
  });

  test("tells the buyer how much was refunded", () => {
    const partial = getOrderEmailContent(
      claimed({
        kind: "order_refunded",
        amount: 5000,
        refundedTotal: 5000,
        order: { refundedAmount: 47500 },
      }),
      options,
    );
    assert.match(partial.heading, /^AED\s50\.00 refunded$/);
    assert.match(partial.intro, /refunded AED\s50\.00 on your order/);
    assert.equal(partial.shipTo, null);

    const full = getOrderEmailContent(
      claimed({
        kind: "order_refunded",
        amount: 42500,
        refundedTotal: 47500,
        order: { refundedAmount: 47500 },
      }),
      options,
    );
    assert.match(full.intro, /in full/);
  });
});

describe("formatEmailFrom", () => {
  test("names the sender after the store without breaking the header", () => {
    assert.equal(
      formatEmailFrom('Rayo "Skate" <Co>', "orders@skateshop.dev"),
      '"Rayo Skate Co" <orders@skateshop.dev>',
    );
    assert.equal(
      formatEmailFrom("  ", "orders@skateshop.dev"),
      "orders@skateshop.dev",
    );
  });
});

describe("email errors", () => {
  test("retries outages soon, account problems once fixed, and bad messages never", () => {
    assert.equal(getEmailErrorKind(new Error("socket hang up")), "transient");
    assert.equal(getEmailErrorKind(new Error("render"), "message"), "message");
    assert.equal(
      getEmailErrorKind(createEmailError("quota", "account"), "message"),
      "account",
    );
  });

  test("needs a verified sender once a Resend key is set", () => {
    assert.equal(getEmailFromAddress({}), defaultEmailFrom);
    assert.equal(
      getEmailFromAddress({ RESEND_API_KEY: "re_x", EMAIL_FROM: "a@b.dev" }),
      "a@b.dev",
    );
    assert.throws(
      () => getEmailFromAddress({ RESEND_API_KEY: "re_x" }),
      (error) => getEmailErrorKind(error) === "account",
    );
  });
});
