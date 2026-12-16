import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  formatGiftCardAmountsInput,
  getGiftCardStatus,
  parseGiftCardAmounts,
} from "./gift-cards.ts";

describe("parseGiftCardAmounts", () => {
  test("reads amounts in minor units, smallest first, without repeats", () => {
    assert.deepEqual(parseGiftCardAmounts("100 25 50 25", "usd"), {
      amounts: [2500, 5000, 10_000],
    });
    assert.deepEqual(parseGiftCardAmounts("12.50; 20", "eur"), {
      amounts: [1250, 2000],
    });
    assert.deepEqual(parseGiftCardAmounts("25, 50, 1,000", "usd"), {
      amounts: [2500, 5000, 100_000],
    });
    assert.deepEqual(parseGiftCardAmounts("5000", "jpy"), { amounts: [5000] });
  });

  test("rejects empty, zero, too many and too large amounts", () => {
    assert.ok("error" in parseGiftCardAmounts("  ", "usd"));
    assert.ok("error" in parseGiftCardAmounts("0", "usd"));
    assert.ok("error" in parseGiftCardAmounts("ten", "usd"));
    assert.ok("error" in parseGiftCardAmounts("1 2 3 4 5 6 7", "usd"));
    assert.ok("error" in parseGiftCardAmounts("100001", "usd"));
    assert.deepEqual(parseGiftCardAmounts("100000", "usd"), {
      amounts: [10_000_000],
    });
  });
});

test("formatGiftCardAmountsInput drops empty cents", () => {
  assert.equal(
    formatGiftCardAmountsInput([2500, 1250, 10_000], "usd"),
    "25 12.50 100",
  );
});

test("getGiftCardStatus puts disabled first, then whether money is left", () => {
  assert.equal(getGiftCardStatus({ balance: 100, disabledAt: null }), "active");
  assert.equal(getGiftCardStatus({ balance: 0, disabledAt: null }), "spent");
  assert.equal(
    getGiftCardStatus({ balance: 100, disabledAt: new Date() }),
    "disabled",
  );
});
