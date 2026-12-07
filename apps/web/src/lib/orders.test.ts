import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  formatCityLine,
  formatOrderDate,
  formatOrderDateTime,
  formatOrderNumber,
  getStripeOrderDashboardUrl,
} from "./orders.ts";

describe("orders helpers", () => {
  test("formats short order numbers", () => {
    assert.equal(
      formatOrderNumber("550e8400-e29b-41d4-a716-446655440000"),
      "#550E8400",
    );
  });

  test("writes the city line in the order the address's country uses", () => {
    assert.equal(
      formatCityLine({
        city: "Honolulu",
        state: "HI",
        postalCode: "96815",
        country: "us",
      }),
      "Honolulu, HI 96815",
    );
    assert.equal(
      formatCityLine({
        city: "Sydney",
        state: "NSW",
        postalCode: "2000",
        country: "AU",
      }),
      "Sydney NSW 2000",
    );
    assert.equal(
      formatCityLine({ city: "Berlin", postalCode: "10115", country: "DE" }),
      "10115 Berlin",
    );
  });

  test("builds connected-account Stripe Dashboard URLs for payment intents and checkout sessions", () => {
    assert.equal(
      getStripeOrderDashboardUrl({
        stripeAccountId: "acct_123",
        stripePaymentIntentId: "pi_456",
        stripeCheckoutSessionId: "cs_789",
        isTestMode: true,
      }),
      "https://dashboard.stripe.com/acct_123/test/payments/pi_456",
    );
    assert.equal(
      getStripeOrderDashboardUrl({
        stripeAccountId: "acct_123",
        stripePaymentIntentId: null,
        stripeCheckoutSessionId: "cs_789",
        isTestMode: false,
      }),
      "https://dashboard.stripe.com/acct_123/checkout/sessions/cs_789",
    );
  });

  test("formats relative order dates", () => {
    const now = new Date("2026-12-06T18:00:00Z");
    assert.equal(
      formatOrderDate(new Date("2026-12-06T11:40:00Z"), now),
      "Today, 11:40 am",
    );
    assert.equal(
      formatOrderDate(new Date("2026-12-05T15:00:00Z"), now),
      "Yesterday",
    );
    assert.equal(
      formatOrderDate(new Date("2026-12-03T15:00:00Z"), now),
      "Dec 3",
    );
    assert.equal(
      formatOrderDateTime(new Date("2026-12-06T11:40:00Z"), now),
      "Today at 11:40 am",
    );
  });

  test("finds yesterday by calendar day across a DST change", () => {
    assert.equal(
      formatOrderDate(
        new Date("2027-03-14T15:00:00Z"),
        new Date("2027-03-15T04:30:00Z"),
        "America/New_York",
      ),
      "Yesterday",
    );
  });

  test("formats order dates in the given time zone", () => {
    const now = new Date("2026-12-06T18:00:00Z");
    const orderedAt = new Date("2026-12-06T01:30:00Z");
    assert.equal(
      formatOrderDate(orderedAt, now, "America/Los_Angeles"),
      "Yesterday",
    );
    assert.equal(
      formatOrderDateTime(orderedAt, now, "America/Los_Angeles"),
      "Yesterday at 5:30 pm",
    );
    const tokyoNow = new Date("2026-12-06T10:00:00Z");
    const tokyoOrder = new Date("2026-12-05T23:30:00Z");
    assert.equal(
      formatOrderDateTime(tokyoOrder, tokyoNow, "UTC"),
      "Yesterday at 11:30 pm",
    );
    assert.equal(
      formatOrderDateTime(tokyoOrder, tokyoNow, "Asia/Tokyo"),
      "Today at 8:30 am",
    );
    assert.equal(
      formatOrderDate(new Date("2025-12-31T23:30:00Z"), now, "Asia/Tokyo"),
      "Jan 1",
    );
    assert.equal(
      formatOrderDate(new Date("2025-12-31T23:30:00Z"), now, "UTC"),
      "Dec 31, 2025",
    );
  });
});
