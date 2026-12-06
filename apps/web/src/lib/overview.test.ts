import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { getAverageOrderNote, getSalesDelta } from "./overview.ts";

describe("getSalesDelta", () => {
  test("compares with the 30 days before", () => {
    assert.deepEqual(
      getSalesDelta({
        sales30d: 11800,
        salesPrev30d: 10000,
        orders30d: 4,
        totalPaidOrders: 9,
      }),
      { text: "+18% from the 30 days before", isPositive: true },
    );
  });

  test("tells a store that sold before that it had no recent sales", () => {
    assert.deepEqual(
      getSalesDelta({
        sales30d: 0,
        salesPrev30d: 0,
        orders30d: 0,
        totalPaidOrders: 3,
      }),
      { text: "No sales in the last 30 days", isPositive: false },
    );
    assert.equal(
      getSalesDelta({
        sales30d: 5000,
        salesPrev30d: 0,
        orders30d: 1,
        totalPaidOrders: 3,
      }).text,
      "None in the 30 days before",
    );
  });

  test("only calls a store new when it never sold", () => {
    assert.equal(
      getSalesDelta({
        sales30d: 0,
        salesPrev30d: 0,
        orders30d: 0,
        totalPaidOrders: 0,
      }).text,
      "No paid sales yet",
    );
    assert.equal(
      getSalesDelta({
        sales30d: 5000,
        salesPrev30d: 0,
        orders30d: 1,
        totalPaidOrders: 1,
      }).text,
      "Your first sales",
    );
  });
});

describe("getAverageOrderNote", () => {
  test("separates no recent orders from no orders ever", () => {
    assert.equal(
      getAverageOrderNote({ orders30d: 4, items30d: 6, totalPaidOrders: 4 }),
      "1.5 items per order",
    );
    assert.equal(
      getAverageOrderNote({ orders30d: 0, items30d: 0, totalPaidOrders: 2 }),
      "No orders in the last 30 days",
    );
    assert.equal(
      getAverageOrderNote({ orders30d: 0, items30d: 0, totalPaidOrders: 0 }),
      "No paid orders yet",
    );
  });
});
