import type { ClaimedOrderEmail } from "@skateshop/db/order-emails";

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, test } from "node:test";

import type { EmailMessages } from "./order-email-content.ts";

import {
  getAbandonedCartEmailContent,
  getLowStockEmailContent,
} from "./store-alert-email-content.ts";

function readMessages(locale: string): EmailMessages["en"] {
  return JSON.parse(
    readFileSync(
      new URL(`../messages/${locale}.json`, import.meta.url),
      "utf8",
    ),
  );
}

const options = {
  messages: {
    en: readMessages("en"),
    es: readMessages("es"),
    de: readMessages("de"),
    ar: readMessages("ar"),
  } satisfies EmailMessages,
  siteUrl: new URL("https://skateshop.dev"),
  rootDomain: "skateshop.dev",
};

const token = "5f2c".padEnd(64, "0");

function claimed(
  kind: ClaimedOrderEmail["kind"],
  recipientLocale: string,
  verifiedDomain: string | null = null,
): ClaimedOrderEmail {
  return {
    id: "email_1",
    kind,
    amount: null,
    refundedTotal: null,
    recipient: { email: "buyer@example.com", locale: recipientLocale },
    store: {
      id: "store_1",
      name: "Rayo",
      slug: "rayo",
      logo: null,
      accentColor: "#1D4ED8",
      defaultLocale: "en",
      verifiedDomain,
    },
    order: {
      id: "0c912054-7edc-46d0-b1fe-65e54c0f498a",
      locale: recipientLocale,
      statusToken: token,
      items: [
        {
          id: "item_1",
          productName: "Rayo Deck",
          variantName: "8.25",
          quantity: 2,
          image: { url: "https://cdn.example.com/deck.png", alt: null },
        },
        {
          id: "item_2",
          productName: "Wax",
          variantName: "Default",
          quantity: 1,
          image: null,
        },
      ],
    },
  } as unknown as ClaimedOrderEmail;
}

describe("getAbandonedCartEmailContent", () => {
  test("links back to a cart that refills itself, in the buyer's language", () => {
    const english = getAbandonedCartEmailContent(
      claimed("abandoned_cart", "en"),
      options,
    );
    assert.equal(english.subject, "You left something in your cart at Rayo");
    assert.equal(
      english.action.href,
      `https://rayo.skateshop.dev/cart/restore/${token}`,
    );
    assert.equal(
      english.unsubscribe?.href,
      `https://rayo.skateshop.dev/cart/unsubscribe/${token}`,
    );
    const onDomain = getAbandonedCartEmailContent(
      claimed("abandoned_cart", "en", "rayo.example"),
      options,
    );
    assert.equal(
      onDomain.action.href,
      `https://rayo.example/cart/restore/${token}`,
    );
    assert.equal(
      onDomain.unsubscribe?.href,
      `https://rayo.example/cart/unsubscribe/${token}`,
    );
    assert.deepEqual(
      english.items.map((item) => [item.name, item.variant, item.detail]),
      [
        ["Rayo Deck", "8.25", "Qty 2"],
        ["Wax", null, "Qty 1"],
      ],
    );

    const arabic = getAbandonedCartEmailContent(
      claimed("abandoned_cart", "ar"),
      options,
    );
    assert.equal(arabic.direction, "rtl");
    assert.equal(
      arabic.action.href,
      `https://rayo.skateshop.dev/ar/cart/restore/${token}`,
    );
  });
});

describe("getLowStockEmailContent", () => {
  test("lists what's left and links the owner to inventory", () => {
    const content = getLowStockEmailContent(
      claimed("low_stock", "en"),
      [
        {
          variantId: "variant_1",
          productName: "Rayo Deck",
          variantName: "8.25",
          inventory: 3,
          threshold: 5,
        },
      ],
      options,
    );
    assert.equal(content.subject, "1 item is running low at Rayo");
    assert.match(content.intro, /under the 5 you asked/);
    assert.deepEqual(content.items, [
      {
        name: "Rayo Deck",
        variant: "8.25",
        detail: "3 left",
        imageUrl: "https://cdn.example.com/deck.png",
      },
    ]);
    assert.equal(
      content.action.href,
      "https://skateshop.dev/dashboard/rayo/inventory",
    );
  });
});
