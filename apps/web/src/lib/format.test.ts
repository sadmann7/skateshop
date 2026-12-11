import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { formatPrice, getLanguageName } from "./format.ts";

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

describe("getLanguageName", () => {
  test("names each language in itself, starting with a capital", () => {
    assert.equal(getLanguageName("en"), "English");
    assert.equal(getLanguageName("es"), "Español");
    assert.equal(getLanguageName("de"), "Deutsch");
    assert.equal(getLanguageName("ar"), "العربية");
  });
});
