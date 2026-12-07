import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { canAccountAcceptPayments, isLiveStripeKey } from "./stripe-account.ts";

function account(status: string | undefined, closed = false) {
  return {
    closed,
    configuration: status
      ? { merchant: { capabilities: { card_payments: { status } } } }
      : {},
  } as Parameters<typeof canAccountAcceptPayments>[0];
}

describe("canAccountAcceptPayments", () => {
  test("needs active card payments on an open account", () => {
    assert.equal(canAccountAcceptPayments(account("active")), true);
    assert.equal(canAccountAcceptPayments(account("active", true)), false);
    for (const status of ["pending", "restricted", "rejected", undefined]) {
      assert.equal(canAccountAcceptPayments(account(status)), false, status);
    }
  });
});

describe("isLiveStripeKey", () => {
  test("matches live secret and restricted keys only", () => {
    assert.equal(isLiveStripeKey("sk_live_123"), true);
    assert.equal(isLiveStripeKey("rk_live_123"), true);
    for (const key of [
      "sk_test_123",
      "rk_test_123",
      "pk_live_123",
      "",
      undefined,
    ]) {
      assert.equal(isLiveStripeKey(key), false, key);
    }
  });
});
