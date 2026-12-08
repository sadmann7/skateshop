import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { describeLowStockAlert } from "./low-stock.ts";

describe("describeLowStockAlert", () => {
  test("names the stock level the email comes at, since alerts fire below the saved number", () => {
    assert.equal(
      describeLowStockAlert("3"),
      "You get an email when 2 or fewer are left.",
    );
    assert.equal(
      describeLowStockAlert("1"),
      "You get an email when a product sells out.",
    );
  });

  test("says nothing for a number the form refuses", () => {
    assert.equal(describeLowStockAlert(""), null);
    assert.equal(describeLowStockAlert("0"), null);
    assert.equal(describeLowStockAlert("2.5"), null);
  });
});
