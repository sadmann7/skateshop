import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  type CartDiscountTerms,
  getCartDiscount,
  getDiscountCodeError,
  getGiftCardAmount,
  getGiftCardError,
  parseDiscountCode,
} from "./cart-discount.ts";

const now = new Date("2026-12-08T12:00:00Z");

function terms(overrides: Partial<CartDiscountTerms> = {}): CartDiscountTerms {
  return {
    code: "SPRING20",
    kind: "percent",
    percentOff: 20,
    amountOff: null,
    minimumAmount: null,
    ...overrides,
  };
}

describe("parseDiscountCode", () => {
  test("reads a code the way the owner saved it", () => {
    assert.equal(parseDiscountCode("  spring-20 "), "SPRING-20");
    for (const value of ["", "ab", "spring 20", "SPRING_20", "a".repeat(33)]) {
      assert.equal(parseDiscountCode(value), null, value);
    }
    assert.equal(parseDiscountCode(null), null);
  });
});

describe("getDiscountCodeError", () => {
  const live = {
    endedAt: null,
    expiresAt: null,
    maxRedemptions: null,
    uses: 0,
  };

  test("says why a code can't be used", () => {
    assert.equal(getDiscountCodeError(undefined, now), "unknown");
    assert.equal(getDiscountCodeError(live, now), null);
    assert.equal(
      getDiscountCodeError({ ...live, deletedAt: new Date(0) }, now),
      "unknown",
    );
    assert.equal(
      getDiscountCodeError({ ...live, endedAt: new Date(0) }, now),
      "expired",
    );
    assert.equal(
      getDiscountCodeError({ ...live, expiresAt: now }, now),
      "expired",
    );
    assert.equal(
      getDiscountCodeError(
        { ...live, expiresAt: new Date(now.getTime() + 1000) },
        now,
      ),
      null,
    );
    assert.equal(
      getDiscountCodeError({ ...live, maxRedemptions: 2, uses: 2 }, now),
      "usedUp",
    );
    assert.equal(
      getDiscountCodeError({ ...live, maxRedemptions: 2, uses: 1 }, now),
      null,
    );
  });
});

describe("getCartDiscount", () => {
  const lines = [
    { unitPrice: 5999, quantity: 1 },
    { unitPrice: 1250, quantity: 3 },
  ];

  test("takes a percentage off each line", () => {
    assert.deepEqual(getCartDiscount(terms(), lines), { amount: 1950 });
  });

  test("takes a fixed amount off, never more than the subtotal", () => {
    const amount = terms({ kind: "amount", percentOff: null, amountOff: 1000 });
    assert.deepEqual(getCartDiscount(amount, lines), { amount: 1000 });
    const large = terms({
      kind: "amount",
      percentOff: null,
      amountOff: 50_000,
    });
    assert.deepEqual(getCartDiscount(large, lines), { amount: 9749 });
  });

  test("waits for the minimum subtotal", () => {
    assert.deepEqual(getCartDiscount(terms({ minimumAmount: 10_000 }), lines), {
      error: "minimum",
    });
    assert.deepEqual(getCartDiscount(terms({ minimumAmount: 9749 }), lines), {
      amount: 1950,
    });
  });
});

describe("gift cards in the cart", () => {
  const card = { currency: "usd", balance: 2500, disabledAt: null };

  test("refuses a card in another currency, a disabled card and a spent card", () => {
    assert.equal(getGiftCardError(card, "usd"), null);
    assert.equal(getGiftCardError(card, "eur"), "unknown");
    assert.equal(
      getGiftCardError({ ...card, disabledAt: now }, "usd"),
      "giftCardDisabled",
    );
    assert.equal(
      getGiftCardError({ ...card, balance: 0 }, "usd"),
      "giftCardEmpty",
    );
  });

  test("pays for the items up to the balance", () => {
    assert.equal(
      getGiftCardAmount(2500, [{ unitPrice: 1000, quantity: 1 }]),
      1000,
    );
    assert.equal(
      getGiftCardAmount(2500, [{ unitPrice: 2000, quantity: 2 }]),
      2500,
    );
  });

  test("lets a gift card pay the tax added to the items too", () => {
    assert.equal(
      getGiftCardAmount(2500, [{ unitPrice: 1000, quantity: 1 }], 86),
      1086,
    );
    assert.equal(
      getGiftCardAmount(1050, [{ unitPrice: 1000, quantity: 1 }], 86),
      1050,
    );
  });
});
