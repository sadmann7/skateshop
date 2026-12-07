import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  describePayoutSchedule,
  getPaymentsState,
  getStripeDashboardUrl,
  summarizePayouts,
} from "./payments.ts";

const active = {
  charges_enabled: true,
  payouts_enabled: true,
  details_submitted: true,
  requirements: { currently_due: [], past_due: [], current_deadline: null },
};

describe("getPaymentsState", () => {
  test("takes payments when charges and payouts are on and nothing is due", () => {
    assert.deepEqual(getPaymentsState(active), {
      status: "taking-payments",
      canTakePayments: true,
      deadline: null,
    });
  });

  test("hasn't started before any details reach Stripe", () => {
    assert.equal(
      getPaymentsState({
        ...active,
        charges_enabled: false,
        payouts_enabled: false,
        details_submitted: false,
      }).status,
      "not-started",
    );
  });

  test("needs details while requirements are due, even with charges on", () => {
    assert.deepEqual(
      getPaymentsState({
        ...active,
        requirements: {
          currently_due: ["individual.id_number"],
          past_due: [],
          current_deadline: 1_800_000_000,
        },
      }),
      {
        status: "needs-details",
        canTakePayments: true,
        deadline: 1_800_000_000_000,
      },
    );
  });

  test("needs details when requirements are past due", () => {
    assert.equal(
      getPaymentsState({
        ...active,
        charges_enabled: false,
        requirements: {
          currently_due: [],
          past_due: ["external_account"],
          current_deadline: null,
        },
      }).status,
      "needs-details",
    );
  });

  test("pauses payouts when only payouts are off", () => {
    assert.equal(
      getPaymentsState({ ...active, payouts_enabled: false }).status,
      "payouts-paused",
    );
  });

  test("is in review when details are in but charges are still off", () => {
    assert.equal(
      getPaymentsState({ ...active, charges_enabled: false }).status,
      "in-review",
    );
  });
});

describe("summarizePayouts", () => {
  const balance = {
    available: [
      { amount: 1200, currency: "usd" },
      { amount: 999, currency: "eur" },
    ],
    pending: [{ amount: 3400, currency: "usd" }],
  };
  const payout = (
    id: string,
    status: string,
    arrival: number,
    currency = "usd",
  ) => ({ id, amount: 100, currency, status, arrival_date: arrival });

  test("sums the store's currency and lists upcoming payouts before recent ones", () => {
    const summary = summarizePayouts(
      balance,
      [
        payout("po_paid_old", "paid", 100),
        payout("po_transit", "in_transit", 400),
        payout("po_paid_new", "paid", 300),
        payout("po_pending", "pending", 500),
        payout("po_eur", "paid", 350, "eur"),
      ],
      "usd",
    );

    assert.equal(summary.available, 1200);
    assert.equal(summary.pending, 3400);
    assert.equal(summary.onTheWay?.id, "po_transit");
    assert.equal(summary.onTheWay?.arrivalDate, 400_000);
    assert.deepEqual(
      summary.payouts.map((row) => row.id),
      ["po_transit", "po_pending", "po_paid_new", "po_paid_old"],
    );
  });

  test("has nothing on the way when every payout has landed", () => {
    const summary = summarizePayouts(
      balance,
      [payout("po_paid", "paid", 100)],
      "usd",
    );
    assert.equal(summary.onTheWay, null);
  });

  test("keeps the list short", () => {
    const payouts = Array.from({ length: 8 }, (_, index) =>
      payout(`po_${index}`, "paid", index),
    );
    assert.equal(summarizePayouts(balance, payouts, "usd").payouts.length, 5);
  });
});

describe("describePayoutSchedule", () => {
  test("names the day for weekly and monthly payouts", () => {
    assert.equal(
      describePayoutSchedule({
        interval: "weekly",
        weekly_anchor: "friday",
        monthly_anchor: undefined,
      }),
      "every Friday",
    );
    assert.equal(
      describePayoutSchedule({
        interval: "monthly",
        monthly_anchor: 15,
        weekly_anchor: undefined,
      }),
      "on day 15 of each month",
    );
  });

  test("has no schedule for manual payouts", () => {
    assert.equal(
      describePayoutSchedule({
        interval: "manual",
        weekly_anchor: undefined,
        monthly_anchor: undefined,
      }),
      null,
    );
  });
});

test("links to the connected account's Stripe Dashboard in test mode", () => {
  assert.equal(
    getStripeDashboardUrl("acct_123", true),
    "https://dashboard.stripe.com/acct_123/test",
  );
  assert.equal(
    getStripeDashboardUrl("acct_123", false),
    "https://dashboard.stripe.com/acct_123",
  );
});
