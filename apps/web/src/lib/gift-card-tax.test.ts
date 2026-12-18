import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  getCalculatedTax,
  getTaxCalculationParams,
  getTaxReversal,
  isTaxLocationError,
  readShippingAddress,
} from "./gift-card-tax.ts";

function form(values: Record<string, string>) {
  const formData = new FormData();
  for (const [name, value] of Object.entries(values)) {
    formData.set(name, value);
  }
  return formData;
}

const address = {
  name: " Alex Rivera ",
  line1: "185 Berry St",
  line2: "",
  city: "San Francisco",
  state: "CA",
  postalCode: "94107",
};

describe("readShippingAddress", () => {
  test("trims the fields, drops empty optional ones and uses the store's country", () => {
    assert.deepEqual(readShippingAddress(form(address), "us"), {
      name: "Alex Rivera",
      line1: "185 Berry St",
      city: "San Francisco",
      state: "CA",
      postalCode: "94107",
      country: "US",
    });
  });

  test("needs a name, street, city and postal code", () => {
    for (const name of ["name", "line1", "city", "postalCode"]) {
      assert.equal(
        readShippingAddress(form({ ...address, [name]: "  " }), "us"),
        null,
      );
    }
    assert.ok(readShippingAddress(form({ ...address, state: "" }), "us"));
    assert.equal(
      readShippingAddress(form({ ...address, postalCode: "" }), "ae")
        ?.postalCode,
      "",
    );
  });
});

describe("getTaxCalculationParams", () => {
  test("taxes the full item prices and the chosen shipping at the buyer's address", () => {
    const params = getTaxCalculationParams({
      currency: "usd",
      taxCode: "txcd_30071000",
      items: [{ variantId: "variant_1", unitPrice: 999, quantity: 2 }],
      shippingAmount: 500,
      address: {
        name: "Alex Rivera",
        line1: "185 Berry St",
        city: "San Francisco",
        state: "CA",
        postalCode: "94107",
        country: "US",
      },
    });
    assert.deepEqual(params.line_items, [
      {
        amount: 1998,
        quantity: 2,
        reference: "variant_1",
        tax_behavior: "exclusive",
        tax_code: "txcd_30071000",
      },
    ]);
    assert.deepEqual(params.shipping_cost, {
      amount: 500,
      tax_behavior: "exclusive",
      tax_code: "txcd_92010001",
    });
    assert.equal(params.customer_details?.address?.postal_code, "94107");
    assert.equal(params.customer_details?.address_source, "shipping");
  });

  test("leaves shipping out when the store has no rates", () => {
    const params = getTaxCalculationParams({
      currency: "eur",
      taxCode: "txcd_99999999",
      items: [{ variantId: "variant_1", unitPrice: 1000, quantity: 1 }],
      shippingAmount: null,
      address: {
        name: "Alex",
        line1: "Hauptstr. 1",
        city: "Berlin",
        postalCode: "10115",
        country: "DE",
      },
    });
    assert.equal(params.shipping_cost, undefined);
    assert.equal(params.line_items[0]?.tax_behavior, "inclusive");
  });
});

describe("getCalculatedTax", () => {
  const calculation = {
    id: "taxcalc_1",
    tax_amount_exclusive: 222,
    tax_amount_inclusive: 0,
    shipping_cost: { amount_tax: 50 } as never,
  };

  test("adds tax left out of the prices and keeps the items' part apart from shipping's", () => {
    assert.deepEqual(getCalculatedTax(calculation, "usd"), {
      calculationId: "taxcalc_1",
      amount: 222,
      itemsAmount: 172,
      isAdded: true,
    });
  });

  test("reads tax included in the prices without adding it", () => {
    assert.deepEqual(
      getCalculatedTax(
        {
          ...calculation,
          tax_amount_exclusive: 0,
          tax_amount_inclusive: 160,
          shipping_cost: null,
        },
        "eur",
      ),
      {
        calculationId: "taxcalc_1",
        amount: 160,
        itemsAmount: 160,
        isAdded: false,
      },
    );
  });
});

describe("isTaxLocationError", () => {
  test("matches only Stripe's error for an address it can't tax", () => {
    const error = Object.assign(new Error("Bad address"), {
      code: "customer_tax_location_invalid",
    });
    assert.ok(isTaxLocationError(error));
    assert.equal(isTaxLocationError(new Error("Network")), false);
  });
});

describe("getTaxReversal", () => {
  const paid = {
    status: "paid",
    total: 1219,
    discountTotal: 0,
    giftCardTotal: 1501,
    refundedAmount: 0,
    reversedAmount: 0,
  };

  test("reverses nothing while the order stands", () => {
    assert.equal(getTaxReversal(paid), null);
  });

  test("reverses the gross of what a partial refund paid back, then the rest once refunded in full", () => {
    const partial = { ...paid, status: "paid", refundedAmount: 400 };
    assert.deepEqual(getTaxReversal(partial), {
      target: 893,
      amount: 893,
      mode: "partial",
    });
    assert.equal(getTaxReversal({ ...partial, reversedAmount: 893 }), null);
    assert.deepEqual(
      getTaxReversal({
        ...partial,
        status: "refunded",
        refundedAmount: 1219,
        reversedAmount: 893,
      }),
      { target: 2720, amount: 1827, mode: "partial" },
    );
  });

  test("reverses the whole sale, gift card part included, when canceled", () => {
    assert.deepEqual(getTaxReversal({ ...paid, status: "canceled" }), {
      target: 2720,
      amount: 2720,
      mode: "full",
    });
  });
});
