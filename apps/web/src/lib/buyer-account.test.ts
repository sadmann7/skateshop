import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { formatAddressLines, getAccountReturnPath } from "./buyer-account.ts";

describe("getAccountReturnPath", () => {
  test("returns to the cart or the account, never anywhere else", () => {
    assert.equal(getAccountReturnPath("cart"), "/cart");
    assert.equal(getAccountReturnPath(""), "/account");
    assert.equal(getAccountReturnPath("//evil.example"), "/account");
    assert.equal(getAccountReturnPath("https://evil.example"), "/account");
  });
});

describe("formatAddressLines", () => {
  test("orders the city line the way the country writes it", () => {
    assert.deepEqual(
      formatAddressLines({
        name: "Ana Buyer",
        line1: "1 Main St",
        line2: "Apt 4",
        city: "Austin",
        state: "TX",
        postalCode: "78701",
        country: "US",
      }),
      ["Ana Buyer", "1 Main St, Apt 4", "Austin, TX 78701"],
    );
    assert.deepEqual(
      formatAddressLines({
        name: "Ana Buyer",
        line1: "Hauptstraße 1",
        line2: null,
        city: "Berlin",
        state: null,
        postalCode: "10115",
        country: "DE",
      }),
      ["Ana Buyer", "Hauptstraße 1", "10115 Berlin"],
    );
  });
});
