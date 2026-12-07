import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { summarizeBalance } from "./stripe-balance.ts";

describe("summarizeBalance", () => {
  test("adds available and pending funds in the store's currency", () => {
    const summary = summarizeBalance(
      {
        available: [
          { amount: 30000, currency: "usd" },
          { amount: 9900, currency: "eur" },
        ],
        pending: [{ amount: 11230, currency: "usd" }],
      },
      [],
      "usd",
    );
    assert.deepEqual(summary, { amount: 41230, nextPayoutAt: null });
  });

  test("picks the earliest upcoming payout in the store's currency", () => {
    const summary = summarizeBalance(
      { available: [], pending: [] },
      [
        { arrival_date: 1796774400, currency: "usd", status: "pending" },
        { arrival_date: 1796688000, currency: "usd", status: "in_transit" },
        { arrival_date: 1796601600, currency: "eur", status: "pending" },
        { arrival_date: 1796515200, currency: "usd", status: "paid" },
      ],
      "usd",
    );
    assert.equal(
      summary.nextPayoutAt?.toISOString(),
      "2026-12-08T00:00:00.000Z",
    );
  });
});
