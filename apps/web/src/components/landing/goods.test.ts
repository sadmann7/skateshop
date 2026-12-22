import assert from "node:assert/strict";
import { test } from "node:test";

import { ownPriceDefault, parseOwnPrice } from "./goods.ts";

test("a typed price is read in the ways people write it", () => {
  assert.equal(parseOwnPrice("40"), 4000);
  assert.equal(parseOwnPrice("12.50"), 1250);
  assert.equal(parseOwnPrice("12,50"), 1250);
  assert.equal(parseOwnPrice("$45"), 4500);
  assert.equal(parseOwnPrice("1,200"), 120_000);
  assert.equal(parseOwnPrice(""), ownPriceDefault);
  assert.equal(parseOwnPrice("-5"), ownPriceDefault);
});
