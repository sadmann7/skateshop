import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  type DiscountFormValues,
  formatDiscountValue,
  getCouponParams,
  getDiscountStatus,
  getEndsOn,
  getPromotionCodeParams,
  getUsedLimitError,
  parseDiscountForm,
} from "./discount-codes.ts";

const now = new Date("2026-12-07T12:00:00Z");

function form(overrides: Partial<DiscountFormValues> = {}): DiscountFormValues {
  return {
    code: " spring20 ",
    kind: "percent",
    value: "20",
    minimumAmount: "",
    maxRedemptions: "",
    endsOn: "",
    timeZone: "UTC",
    ...overrides,
  };
}

function terms(overrides: Partial<DiscountFormValues> = {}, currency = "usd") {
  const result = parseDiscountForm(form(overrides), currency, now);
  assert.ok("terms" in result, JSON.stringify(result));
  return result.terms;
}

function errors(overrides: Partial<DiscountFormValues>, currency = "usd") {
  const result = parseDiscountForm(form(overrides), currency, now);
  assert.ok("errors" in result);
  return result.errors;
}

describe("parseDiscountForm", () => {
  test("reads a percentage code in capitals", () => {
    assert.deepEqual(terms(), {
      code: "SPRING20",
      kind: "percent",
      percentOff: 20,
      amountOff: null,
      currency: "usd",
      minimumAmount: null,
      maxRedemptions: null,
      expiresAt: null,
    });
  });

  test("reads fixed amounts and minimums in the store's currency", () => {
    const usd = terms({ kind: "amount", value: "5", minimumAmount: "50" });
    assert.equal(usd.amountOff, 500);
    assert.equal(usd.minimumAmount, 5000);
    assert.equal(usd.percentOff, null);

    const jpy = terms(
      { kind: "amount", value: "500", minimumAmount: "3000" },
      "jpy",
    );
    assert.equal(jpy.amountOff, 500);
    assert.equal(jpy.minimumAmount, 3000);
    assert.equal(jpy.currency, "jpy");
  });

  test("ends a code after the chosen day in the owner's time zone", () => {
    assert.equal(
      terms({ endsOn: "2026-12-31", timeZone: "UTC" }).expiresAt?.toISOString(),
      "2027-01-01T00:00:00.000Z",
    );
    assert.equal(
      terms({
        endsOn: "2026-12-31",
        timeZone: "America/New_York",
      }).expiresAt?.toISOString(),
      "2027-01-01T05:00:00.000Z",
    );
    assert.ok(terms({ endsOn: "2026-12-07" }).expiresAt);
  });

  test("refuses an end date that has passed or doesn't exist", () => {
    assert.equal(
      errors({ endsOn: "2026-12-06" }).endsOn,
      "Pick today or a later date.",
    );
    assert.equal(
      errors({ endsOn: "2026-02-30" }).endsOn,
      "Pick a date, or leave it empty.",
    );
  });

  test("refuses codes and values Stripe can't take", () => {
    assert.ok(errors({ code: "" }).code);
    assert.ok(errors({ code: "spring sale" }).code);
    assert.ok(errors({ code: "AB" }).code);
    assert.ok(errors({ code: "SPRING_20" }).code);
    assert.ok(errors({ value: "0" }).value);
    assert.ok(errors({ value: "101" }).value);
    assert.ok(errors({ value: "12.5" }).value);
    assert.ok(errors({ kind: "amount", value: "0" }).value);
    assert.ok(errors({ minimumAmount: "0" }).minimumAmount);
    assert.ok(errors({ maxRedemptions: "0" }).maxRedemptions);
    assert.ok(errors({ maxRedemptions: "1.5" }).maxRedemptions);
  });
});

describe("Stripe coupon and promotion code", () => {
  test("takes a fixed amount off in the store's currency", () => {
    assert.deepEqual(
      getCouponParams(terms({ kind: "amount", value: "5" }, "eur")),
      {
        duration: "once",
        name: "SPRING20",
        amount_off: 500,
        currency: "eur",
      },
    );
    assert.deepEqual(getCouponParams(terms()), {
      duration: "once",
      name: "SPRING20",
      percent_off: 20,
    });
  });

  test("passes the end date, limit and minimum order to Stripe", () => {
    const params = getPromotionCodeParams(
      terms({
        minimumAmount: "50",
        maxRedemptions: "100",
        endsOn: "2026-12-31",
      }),
      { id: "discount_1", couponId: "coupon_1", uses: 0 },
    );
    assert.deepEqual(params, {
      promotion: { type: "coupon", coupon: "coupon_1" },
      code: "SPRING20",
      metadata: { discountCodeId: "discount_1" },
      max_redemptions: 100,
      expires_at: Date.UTC(2027, 0, 1) / 1000,
      restrictions: { minimum_amount: 5000, minimum_amount_currency: "usd" },
    });
  });

  test("leaves out the limits a code doesn't have", () => {
    assert.deepEqual(
      getPromotionCodeParams(terms(), {
        id: "discount_1",
        couponId: "coupon_1",
        uses: 0,
      }),
      {
        promotion: { type: "coupon", coupon: "coupon_1" },
        code: "SPRING20",
        metadata: { discountCodeId: "discount_1" },
      },
    );
  });

  test("counts earlier uses against the limit when a code is edited", () => {
    const edited = terms({ maxRedemptions: "10" });
    assert.equal(
      getPromotionCodeParams(edited, {
        id: "discount_1",
        couponId: "coupon_2",
        uses: 7,
      }).max_redemptions,
      3,
    );
    assert.equal(getUsedLimitError(10, 7), null);
    assert.equal(getUsedLimitError(null, 7), null);
    assert.equal(
      getUsedLimitError(7, 7),
      "Buyers have used it 7 times. Set a limit above 7, or leave it empty.",
    );
    assert.match(getUsedLimitError(1, 1) ?? "", /used it once/);
  });
});

describe("getDiscountStatus", () => {
  const code = {
    endedAt: null,
    expiresAt: null,
    maxRedemptions: null,
    uses: 0,
  };

  test("stays active until it ends, expires or runs out", () => {
    assert.equal(getDiscountStatus(code, now), "active");
    assert.equal(
      getDiscountStatus(
        { ...code, expiresAt: new Date("2026-12-08T00:00:00Z") },
        now,
      ),
      "active",
    );
    assert.equal(
      getDiscountStatus(
        { ...code, expiresAt: new Date("2026-12-07T12:00:00Z") },
        now,
      ),
      "expired",
    );
    assert.equal(
      getDiscountStatus({ ...code, maxRedemptions: 3, uses: 2 }, now),
      "active",
    );
    assert.equal(
      getDiscountStatus({ ...code, maxRedemptions: 3, uses: 3 }, now),
      "usedUp",
    );
    assert.equal(
      getDiscountStatus(
        {
          endedAt: now,
          expiresAt: new Date("2026-01-01T00:00:00Z"),
          maxRedemptions: 1,
          uses: 1,
        },
        now,
      ),
      "ended",
    );
  });
});

describe("discount labels", () => {
  test("shows the value and the last day the code works", () => {
    assert.equal(formatDiscountValue(terms()), "20% off");
    assert.equal(
      formatDiscountValue(terms({ kind: "amount", value: "5" }, "eur")),
      "€5.00 off",
    );
    assert.equal(
      getEndsOn(new Date("2027-01-01T05:00:00Z"), "America/New_York"),
      "2026-12-31",
    );
  });
});
