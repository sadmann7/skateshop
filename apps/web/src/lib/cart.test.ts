import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { maxCartLines, maxLineQuantity } from "./cart-limits.ts";
import {
  addCartLine,
  capCartLines,
  countCartItems,
  emptyCart,
  getCartCookieName,
  parseCart,
  parseCartEmail,
  serializeCart,
  setCartLine,
} from "./cart.ts";

const deck = "0b8a4c1e-2f3d-4e5f-8a9b-0c1d2e3f4a5b";
const wheels = "1c9b5d2f-3a4e-4f6a-9b0c-1d2e3f4a5b6c";

function variantId(index: number) {
  return `00000000-0000-4000-8000-${String(index).padStart(12, "0")}`;
}

describe("parseCart", () => {
  test("reads back what serializeCart wrote", () => {
    const cart = {
      lines: [
        { variantId: deck, quantity: 2 },
        { variantId: wheels, quantity: 1 },
      ],
      checkout: {
        sessionId: "cs_test_123",
        orderId: "2d0a5e3f-4b5c-4d6e-8f7a-9b0c1d2e3f4a",
      },
      email: "late@example.com",
      wantsReminder: true,
      discountCodeId: "3e1b6f2a-5c4d-4e7f-9a8b-1c2d3e4f5a6b",
      giftCardId: "5a4b3c2d-1e0f-4a9b-8c7d-6e5f4a3b2c1d",
    };
    assert.deepEqual(parseCart(serializeCart(cart)), cart);
    assert.deepEqual(parseCart(serializeCart(emptyCart)), emptyCart);
  });

  test("starts empty for a missing, broken or foreign cookie", () => {
    for (const value of [
      undefined,
      "",
      "not json",
      "[]",
      '{"l":"nope"}',
      '{"l":[],"s":"pi_123"}',
    ]) {
      assert.deepEqual(parseCart(value), emptyCart, String(value));
    }
  });

  test("keeps a checkout only with both its session and order", () => {
    const sessionOnly = JSON.stringify({ l: [], s: "cs_test_123" });
    assert.equal(parseCart(sessionOnly).checkout, null);
    const badOrder = JSON.stringify({ l: [], s: "cs_test_123", o: "1" });
    assert.deepEqual(parseCart(badOrder), emptyCart);
  });

  test("drops lines that aren't variant IDs and merges repeats", () => {
    const value = JSON.stringify({
      l: [
        [deck, 1],
        ["../../etc", 3],
        [deck.toUpperCase(), 2],
        [wheels, 0],
        [wheels, -4],
      ],
    });
    assert.deepEqual(parseCart(value).lines, [
      { variantId: deck, quantity: 3 },
    ]);
  });

  test("caps quantities and the number of lines", () => {
    const value = JSON.stringify({
      l: [
        [deck, 5000],
        ...Array.from({ length: maxCartLines + 5 }, (_, i) => [
          variantId(i),
          1,
        ]),
      ],
    });
    const { lines } = parseCart(value);
    assert.equal(lines.length, maxCartLines);
    assert.equal(lines[0]?.quantity, maxLineQuantity);
  });
});

describe("setCartLine", () => {
  test("adds, changes and removes a line", () => {
    let lines = setCartLine([], deck, 2);
    assert.deepEqual(lines, [{ variantId: deck, quantity: 2 }]);
    lines = setCartLine(lines, deck, 5);
    assert.deepEqual(lines, [{ variantId: deck, quantity: 5 }]);
    lines = setCartLine(lines, deck, 0);
    assert.deepEqual(lines, []);
  });

  test("won't add a line past the cap", () => {
    const full = Array.from({ length: maxCartLines }, (_, i) => ({
      variantId: variantId(i),
      quantity: 1,
    }));
    assert.equal(setCartLine(full, deck, 1), full);
  });
});

describe("addCartLine", () => {
  test("adds to the quantity already in the cart", () => {
    const lines = addCartLine(addCartLine([], deck, 1), deck, 2);
    assert.deepEqual(lines, [{ variantId: deck, quantity: 3 }]);
    assert.equal(countCartItems(addCartLine(lines, wheels, 4)), 7);
  });
});

describe("capCartLines", () => {
  test("lowers only the lines over the limit", () => {
    const lines = [
      { variantId: deck, quantity: 12 },
      { variantId: wheels, quantity: 10 },
    ];
    assert.deepEqual(capCartLines(lines, 10), [
      { variantId: deck, quantity: 10 },
      { variantId: wheels, quantity: 10 },
    ]);
  });

  test("returns the same lines when none is over the limit", () => {
    const lines = [{ variantId: deck, quantity: 10 }];
    assert.equal(capCartLines(lines, 10), lines);
  });
});

test("each store has its own cookie", () => {
  assert.notEqual(getCartCookieName("store-a"), getCartCookieName("store-b"));
});

describe("parseCartEmail", () => {
  test("trims a valid email and rejects anything else", () => {
    assert.equal(parseCartEmail("  late@example.com "), "late@example.com");
    for (const value of ["", "late", "late@", "@example.com", "a b@c.com"]) {
      assert.equal(parseCartEmail(value), null, value);
    }
    assert.equal(parseCartEmail(`${"a".repeat(250)}@example.com`), null);
  });
});
