import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { getItemsRefundAmount } from "./refund-amount.ts";

describe("getItemsRefundAmount", () => {
  test("leaves out the share a gift card paid, like a discount", () => {
    const order = {
      subtotal: 10_000,
      discountTotal: 0,
      giftCardTotal: 4000,
      shippingTotal: 800,
      taxTotal: 0,
      total: 6800,
    };
    assert.equal(getItemsRefundAmount(5000, order), 3000);
    assert.equal(
      getItemsRefundAmount(5000, { ...order, giftCardTotal: 0, total: 10_800 }),
      5000,
    );
  });

  test("adds tax on what the buyer paid after the gift card", () => {
    assert.equal(
      getItemsRefundAmount(10_000, {
        subtotal: 10_000,
        discountTotal: 1000,
        giftCardTotal: 4000,
        shippingTotal: 0,
        taxTotal: 500,
        total: 5500,
      }),
      5500,
    );
  });
});
