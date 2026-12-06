import type Stripe from "stripe";

import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  canAccountAcceptPayments,
  getAccountCreateParams,
  getAccountId,
} from "./connect.ts";

function account(
  status: string | undefined,
  closed = false,
): Stripe.V2.Core.Account {
  return {
    id: "acct_1",
    closed,
    configuration: status
      ? { merchant: { capabilities: { card_payments: { status } } } }
      : {},
  } as unknown as Stripe.V2.Core.Account;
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

describe("getAccountCreateParams", () => {
  test("asks for card payments with Stripe owning fees and losses", () => {
    const params = getAccountCreateParams({
      name: "Kickflip Supply",
      country: "us",
      currency: "usd",
      contactEmail: "owner@example.com",
    });

    assert.equal(params.display_name, "Kickflip Supply");
    assert.equal(params.contact_email, "owner@example.com");
    assert.equal(params.dashboard, "full");
    assert.equal(params.identity?.country, "us");
    assert.equal(params.defaults?.currency, "usd");
    assert.deepEqual(params.configuration?.merchant?.capabilities, {
      card_payments: { requested: true },
    });
    assert.deepEqual(params.defaults?.responsibilities, {
      fees_collector: "stripe",
      losses_collector: "stripe",
    });
  });

  test("leaves out a missing contact email", () => {
    const params = getAccountCreateParams({
      name: "Rayo Skate",
      country: "ae",
      currency: "aed",
      contactEmail: null,
    });
    assert.equal("contact_email" in params, false);
  });
});

describe("getAccountId", () => {
  test("reads the account from account events", () => {
    for (const type of [
      "v2.core.account.updated",
      "v2.core.account.closed",
      "v2.core.account[configuration.merchant].capability_status_updated",
      "v2.core.account[requirements].updated",
    ]) {
      assert.equal(
        getAccountId({ type, related_object: { id: "acct_1" } } as never),
        "acct_1",
        type,
      );
    }
  });

  test("ignores other events", () => {
    for (const type of [
      "v2.core.account_link.returned",
      "v2.core.account_person.updated",
      "v1.checkout.session.completed",
    ]) {
      assert.equal(
        getAccountId({ type, related_object: { id: "x" } } as never),
        null,
        type,
      );
    }
  });
});
