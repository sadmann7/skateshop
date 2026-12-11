import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  formatCountries,
  getShippingCountries,
  getShippingNote,
} from "./shipping.ts";

const pickup = { amount: 0, kind: "pickup" } as const;
const standard = { amount: 599, kind: "delivery" } as const;

describe("getShippingCountries", () => {
  test("covers the store's country when it delivers or charges nothing", () => {
    assert.deepEqual(getShippingCountries("us", []), ["US"]);
    assert.deepEqual(getShippingCountries("us", [pickup, standard]), ["US"]);
  });

  test("covers no country when the store only offers pickup", () => {
    assert.deepEqual(getShippingCountries("us", [pickup]), []);
  });
});

describe("formatCountries", () => {
  test("names countries in the page's language", () => {
    assert.equal(formatCountries(["US"], "en"), "United States");
    assert.equal(formatCountries(["US"], "es"), "Estados Unidos");
    assert.equal(
      formatCountries(["US", "CA"], "en"),
      "United States and Canada",
    );
  });
});

describe("getShippingNote", () => {
  test("says shipping is free only when there are no rates or a free delivery rate", () => {
    assert.deepEqual(getShippingNote([]), { key: "shippingFree" });
    assert.deepEqual(
      getShippingNote([{ amount: 0, kind: "delivery" }, standard]),
      { key: "shippingFreeOption" },
    );
  });

  test("doesn't count free pickup as free shipping", () => {
    assert.deepEqual(getShippingNote([pickup, standard]), {
      key: "shippingFromOrPickup",
      amount: 599,
    });
    assert.deepEqual(getShippingNote([standard]), {
      key: "shippingFrom",
      amount: 599,
    });
  });

  test("talks about pickup when that is all the store offers", () => {
    assert.deepEqual(getShippingNote([pickup]), { key: "pickupFree" });
    assert.deepEqual(getShippingNote([{ amount: 300, kind: "pickup" }]), {
      key: "pickupFrom",
      amount: 300,
    });
  });
});
