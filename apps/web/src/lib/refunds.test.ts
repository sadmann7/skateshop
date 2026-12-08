import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  getRefundItems,
  getStripeRefundAmount,
  isDeclinedStripeError,
  isUnsentRefundExpired,
  reconcileUnsentRefunds,
} from "./refunds.ts";

function stripeError(type: string) {
  return Object.assign(new Error(type), { type });
}

describe("getStripeRefundAmount", () => {
  const order = { orderTotal: 15000, orderRefundedAmount: 0 };

  test("refunds the rest of the charge when the refund covers the rest of the order", () => {
    assert.equal(
      getStripeRefundAmount({
        ...order,
        orderRefundedAmount: 6000,
        refundAmount: 9000,
        chargeAmount: 15000,
        chargeAmountRefunded: 6000,
      }),
      undefined,
    );
  });

  test("asks for the refund's share of a charge in another currency", () => {
    assert.equal(
      getStripeRefundAmount({
        ...order,
        refundAmount: 6000,
        chargeAmount: 1_450_000,
        chargeAmountRefunded: 0,
      }),
      580_000,
    );
  });

  test("never asks for more than is left on the charge", () => {
    assert.equal(
      getStripeRefundAmount({
        ...order,
        refundAmount: 6001,
        chargeAmount: 15000,
        chargeAmountRefunded: 9000,
      }),
      6000,
    );
  });
});

describe("isDeclinedStripeError", () => {
  test("treats Stripe's answers as declined and network errors as unknown", () => {
    assert.equal(
      isDeclinedStripeError(stripeError("StripeInvalidRequestError")),
      true,
    );
    assert.equal(isDeclinedStripeError(stripeError("StripeCardError")), true);
    assert.equal(
      isDeclinedStripeError(stripeError("StripeConnectionError")),
      false,
    );
    assert.equal(isDeclinedStripeError(stripeError("StripeAPIError")), false);
    assert.equal(isDeclinedStripeError(new Error("network")), false);
  });
});

describe("getRefundItems", () => {
  test("reads the quantities to refund, skipping empty and zero ones", () => {
    const formData = new FormData();
    formData.set("requestId", "x");
    formData.set("quantity:a", "2");
    formData.set("quantity:b", "0");
    formData.set("quantity:c", "");
    formData.set("quantity:d", "1.5");
    assert.deepEqual(getRefundItems(formData), [
      { orderItemId: "a", quantity: 2 },
      { orderItemId: "d", quantity: 1.5 },
    ]);
  });
});

describe("reconcileUnsentRefunds", () => {
  test("links refunds Stripe has and frees only old ones it doesn't", () => {
    const now = new Date("2026-12-08T12:00:00Z");
    const minutesAgo = (minutes: number) =>
      new Date(now.getTime() - minutes * 60 * 1000);
    assert.deepEqual(
      reconcileUnsentRefunds(
        [
          { id: "made", createdAt: minutesAgo(30) },
          { id: "lost", createdAt: minutesAgo(6) },
          { id: "running", createdAt: minutesAgo(1) },
        ],
        [
          { id: "re_made", orderRefundId: "made" },
          { id: "re_other", orderRefundId: null },
        ],
        now,
      ),
      { found: [{ id: "made", stripeRefundId: "re_made" }], missing: ["lost"] },
    );
  });
});

describe("isUnsentRefundExpired", () => {
  test("expires only an old refund Stripe hasn't confirmed", () => {
    const now = new Date("2026-12-08T12:00:00Z");
    const old = new Date(now.getTime() - 10 * 60 * 1000);
    const fresh = new Date(now.getTime() - 60 * 1000);
    assert.equal(isUnsentRefundExpired({ createdAt: old }, now), true);
    assert.equal(isUnsentRefundExpired({ createdAt: fresh }, now), false);
    assert.equal(
      isUnsentRefundExpired({ createdAt: old, stripeRefundId: "re_1" }, now),
      false,
    );
  });
});
