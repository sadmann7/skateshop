import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { getAverageOrderNote, getChange, getSalesDelta } from "./overview.ts";

describe("getSalesDelta", () => {
  test("compares with the 30 days before", () => {
    assert.deepEqual(
      getSalesDelta({
        range: "30d",
        sales: 11800,
        previousSales: 10000,
        orders: 4,
        totalPaidOrders: 9,
      }),
      { text: "\u2068+18%\u2069 from the 30 days before", isPositive: true },
    );
  });

  test("names the range it compares with", () => {
    assert.equal(
      getSalesDelta({
        range: "12m",
        sales: 9000,
        previousSales: 10000,
        orders: 4,
        totalPaidOrders: 9,
      }).text,
      "\u2068−10%\u2069 from the 12 months before",
    );
  });

  test("tells a store that sold before that it had no recent sales", () => {
    assert.deepEqual(
      getSalesDelta({
        range: "30d",
        sales: 0,
        previousSales: 0,
        orders: 0,
        totalPaidOrders: 3,
      }),
      { text: "No sales in the last 30 days", isPositive: false },
    );
    assert.equal(
      getSalesDelta({
        range: "30d",
        sales: 5000,
        previousSales: 0,
        orders: 1,
        totalPaidOrders: 3,
      }).text,
      "None in the 30 days before",
    );
  });

  test("only calls a store new when it never sold", () => {
    assert.equal(
      getSalesDelta({
        range: "30d",
        sales: 0,
        previousSales: 0,
        orders: 0,
        totalPaidOrders: 0,
      }).text,
      "No paid sales yet",
    );
    assert.equal(
      getSalesDelta({
        range: "30d",
        sales: 5000,
        previousSales: 0,
        orders: 1,
        totalPaidOrders: 1,
      }).text,
      "Your first sales",
    );
  });
});

describe("getAverageOrderNote", () => {
  test("separates no recent orders from no orders ever", () => {
    assert.equal(
      getAverageOrderNote({
        range: "30d",
        orders: 4,
        items: 6,
        totalPaidOrders: 4,
      }),
      "1.5 items per order",
    );
    assert.equal(
      getAverageOrderNote({
        range: "30d",
        orders: 0,
        items: 0,
        totalPaidOrders: 2,
      }),
      "No orders in the last 30 days",
    );
    assert.equal(
      getAverageOrderNote({
        range: "30d",
        orders: 0,
        items: 0,
        totalPaidOrders: 0,
      }),
      "No paid orders yet",
    );
  });
});

describe("getChange", () => {
  test("has no change without a previous value", () => {
    assert.equal(getChange(500, 0), null);
    assert.deepEqual(getChange(0, 400), {
      text: "\u2068−100%\u2069",
      pct: -100,
    });
    assert.deepEqual(getChange(400, 400), { text: "\u20680%\u2069", pct: 0 });
  });
});
