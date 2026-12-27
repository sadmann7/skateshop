import assert from "node:assert/strict";
import { test } from "node:test";

import { getNameDirection } from "./locales.ts";

test("a name reads in the direction of most of its letters", () => {
  assert.equal(getNameDirection("Maple Street Deck"), "ltr");
  assert.equal(getNameDirection("808"), "ltr");
  assert.equal(getNameDirection("Maple Street Deck كوبنهاغن"), "ltr");
  assert.equal(getNameDirection("لوح تزلج"), "rtl");
  assert.equal(getNameDirection("Vans حذاء تزلج للشارع"), "rtl");
});
