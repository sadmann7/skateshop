import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { describeLowStockAlert } from "./low-stock.ts";

describe("describeLowStockAlert", () => {
  test("names the stock level the email comes at, since alerts fire below the saved number", () => {
    assert.equal(
      describeLowStockAlert("3"),
      "You get an email when a sale leaves an item with 2 or fewer left.",
    );
    assert.equal(
      describeLowStockAlert("2"),
      "You get an email when a sale leaves an item with 1 or none left.",
    );
    assert.equal(
      describeLowStockAlert("1"),
      "You get an email when a sale leaves an item sold out.",
    );
  });

  test("asks for a number the form accepts", () => {
    for (const value of ["", "0", "2.5", "10001", "-3"]) {
      assert.equal(
        describeLowStockAlert(value),
        "Enter a whole number from 1 to 10,000.",
      );
    }
  });
});
