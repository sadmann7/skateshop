import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { formatPrice } from "./format.ts";

describe("formatPrice", () => {
  test("formats USD prices in English", () => {
    assert.equal(formatPrice(5999, "usd", "en"), "$59.99");
  });

  test("keeps Arabic prices in Latin digits", () => {
    const formatted = formatPrice(22900, "aed", "ar");
    assert.match(formatted, /AED\s*229\.00/);
    assert.doesNotMatch(formatted, /[٠-٩]/);
  });
});
