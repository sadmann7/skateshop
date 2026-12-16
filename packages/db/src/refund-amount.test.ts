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

  test("splits tax worked out on the full price between the buyer and the gift card", () => {
    const order = {
      subtotal: 1998,
      discountTotal: 0,
      giftCardTotal: 1501,
      isTaxedBeforeGiftCard: true,
      shippingTotal: 500,
      taxTotal: 222,
      total: 1219,
    };
    assert.equal(getItemsRefundAmount(999, order), 337);
    assert.equal(getItemsRefundAmount(1998, order), 675);
  });

  test("leaves tax included in the price out of a refund taxed before the gift card", () => {
    assert.equal(
      getItemsRefundAmount(1000, {
        subtotal: 2000,
        discountTotal: 0,
        giftCardTotal: 1000,
        isTaxedBeforeGiftCard: true,
        shippingTotal: 0,
        taxTotal: 333,
        total: 1000,
      }),
      500,
    );
  });
});
