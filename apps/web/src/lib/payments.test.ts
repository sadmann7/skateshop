import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  describePayoutSchedule,
  formatBankName,
  getDueItems,
  getPaymentsSetupStep,
  getPaymentsState,
  getPayoutAccount,
  getStripeDashboardUrl,
  summarizePayouts,
} from "./payments.ts";

const active = {
  charges_enabled: true,
  payouts_enabled: true,
  details_submitted: true,
  requirements: {
    currently_due: [],
    past_due: [],
    current_deadline: null,
    disabled_reason: null,
  },
};

describe("getPaymentsSetupStep", () => {
  test("starts with one button when the store has no Stripe account", () => {
    assert.equal(getPaymentsSetupStep(false, null), "start");
  });

  test("continues setup once the account exists but Stripe has no details yet", () => {
    assert.equal(
      getPaymentsSetupStep(true, {
        status: "not-started",
        canTakePayments: false,
      }),
      "continue",
    );
    assert.equal(
      getPaymentsSetupStep(true, {
        status: "needs-details",
        canTakePayments: false,
      }),
      "continue",
    );
  });

  test("leaves accounts that take payments to their status card", () => {
    assert.equal(
      getPaymentsSetupStep(true, {
        status: "needs-details",
        canTakePayments: true,
      }),
      null,
    );
    assert.equal(
      getPaymentsSetupStep(true, {
        status: "taking-payments",
        canTakePayments: true,
      }),
      null,
    );
    assert.equal(getPaymentsSetupStep(true, null), null);
  });
});

describe("getPaymentsState", () => {
  test("is paused, not in review, when Stripe rejects the account", () => {
    assert.equal(
      getPaymentsState({
        ...active,
        charges_enabled: false,
        payouts_enabled: false,
        requirements: {
          ...active.requirements,
          disabled_reason: "rejected.fraud",
        },
      }).status,
      "disabled",
    );
  });

  test("is paused when Stripe rejects an account part-way through setup", () => {
    assert.equal(
      getPaymentsState({
        ...active,
        charges_enabled: false,
        payouts_enabled: false,
        details_submitted: false,
        requirements: {
          ...active.requirements,
          currently_due: ["individual.id_number"],
          disabled_reason: "rejected.listed",
        },
      }).status,
      "disabled",
    );
  });

  test("stays in review while Stripe verifies submitted details", () => {
    assert.equal(
      getPaymentsState({
        ...active,
        charges_enabled: false,
        requirements: {
          ...active.requirements,
          disabled_reason: "requirements.pending_verification",
        },
      }).status,
      "in-review",
    );
  });

  test("pauses payouts when the payout bank account failed", () => {
    assert.equal(
      getPaymentsState(active, {
        kind: "bank account",
        bankName: null,
        last4: "2227",
        hasFailed: true,
      }).status,
      "payouts-paused",
    );
  });

  test("takes payments when charges and payouts are on and nothing is due", () => {
    assert.deepEqual(getPaymentsState(active), {
      status: "taking-payments",
      canTakePayments: true,
      canPayOut: true,
      deadline: null,
      dueItems: [],
      dueReason: null,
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
          ...active.requirements,
          currently_due: ["individual.id_number"],
          past_due: [],
          current_deadline: 1_800_000_000,
        },
      }),
      {
        status: "needs-details",
        canTakePayments: true,
        canPayOut: true,
        deadline: 1_800_000_000_000,
        dueItems: ["Your ID number"],
        dueReason: null,
      },
    );
  });

  test("needs details when requirements are past due", () => {
    assert.equal(
      getPaymentsState({
        ...active,
        charges_enabled: false,
        requirements: {
          ...active.requirements,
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

function payout(id: string, status: string, arrival: number, currency = "usd") {
  return {
    id,
    amount: 100,
    currency,
    status,
    arrival_date: arrival,
    destination: null,
  };
}

describe("summarizePayouts", () => {
  const balance = {
    available: [
      { amount: 1200, currency: "usd" },
      { amount: 999, currency: "eur" },
    ],
    pending: [{ amount: 3400, currency: "usd" }],
  };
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

describe("getPayoutAccount", () => {
  const bank = {
    object: "bank_account",
    currency: "usd",
    default_for_currency: true,
    last4: "6789",
    status: "new",
  };

  test("picks the default account for the store's currency", () => {
    assert.deepEqual(
      getPayoutAccount(
        [
          { ...bank, currency: "eur", last4: "1111" },
          { ...bank, default_for_currency: false, last4: "2222" },
          bank,
        ],
        "usd",
      ),
      {
        kind: "bank account",
        bankName: null,
        last4: "6789",
        hasFailed: false,
      },
    );
  });

  test("flags an account Stripe couldn't pay out to", () => {
    assert.equal(
      getPayoutAccount([{ ...bank, status: "errored" }], "usd")?.hasFailed,
      true,
    );
    assert.equal(getPayoutAccount([], "usd"), null);
  });
});

describe("getDueItems", () => {
  test("names what Stripe needs in plain words, once each", () => {
    assert.deepEqual(
      getDueItems([
        "business_profile.url",
        "individual.dob.day",
        "individual.dob.month",
        "individual.verification.document",
        "external_account",
        "individual.address.line1",
      ]),
      [
        "Business details",
        "Your date of birth",
        "A photo of your ID",
        "The bank account payouts go to",
        "Personal details",
      ],
    );
  });
});

describe("formatBankName", () => {
  test("softens Stripe's all-caps bank names and keeps mixed case", () => {
    assert.equal(formatBankName("STRIPE TEST BANK"), "Stripe Test Bank");
    assert.equal(formatBankName("JPMorgan Chase"), "JPMorgan Chase");
    assert.equal(formatBankName("BANK OF AMERICA"), "Bank of America");
    assert.equal(formatBankName("CRÉDIT AGRICOLE"), "Crédit Agricole");
    assert.equal(
      formatBankName("PEOPLE'S UNITED BANK"),
      "People's United Bank",
    );
    assert.equal(formatBankName("PNC BANK"), "PNC Bank");
  });
});
