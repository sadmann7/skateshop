import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  parseEmailAlerts,
  parseLineQuantityLimit,
  parseTaxSettings,
} from "./store-settings.ts";

function form(entries: Record<string, string>) {
  const formData = new FormData();
  for (const [key, value] of Object.entries(entries)) {
    formData.set(key, value);
  }
  return formData;
}

describe("parseTaxSettings", () => {
  test("leaves tax alone when the form didn't include it", () => {
    assert.deepEqual(parseTaxSettings(form({ name: "Rayo" })), {});
  });

  test("reads the switch and the tax code", () => {
    assert.deepEqual(
      parseTaxSettings(
        form({ isTaxEnabled: "true", taxCode: "txcd_30071000" }),
      ),
      { value: { isTaxEnabled: true, taxCode: "txcd_30071000" } },
    );
  });

  test("refuses a tax code Stripe wouldn't recognize", () => {
    assert.deepEqual(
      parseTaxSettings(form({ isTaxEnabled: "false", taxCode: "sports" })),
      { error: "Pick what your store sells." },
    );
  });
});

describe("parseEmailAlerts", () => {
  test("leaves email alerts alone when the form didn't include them", () => {
    assert.deepEqual(parseEmailAlerts(form({ name: "Rayo" })), {});
  });

  test("clears the stock level when low-stock emails are off", () => {
    assert.deepEqual(
      parseEmailAlerts(
        form({
          hasAbandonedCartReminders: "true",
          hasLowStockAlerts: "false",
          lowStockThreshold: "abc",
        }),
      ),
      {
        value: { hasAbandonedCartReminders: true, lowStockThreshold: null },
      },
    );
  });

  test("reads the stock level when low-stock emails are on", () => {
    assert.deepEqual(
      parseEmailAlerts(
        form({
          hasAbandonedCartReminders: "false",
          hasLowStockAlerts: "true",
          lowStockThreshold: "05",
        }),
      ),
      { value: { hasAbandonedCartReminders: false, lowStockThreshold: 5 } },
    );
  });

  test("refuses a stock level outside 1 to 10,000", () => {
    for (const level of ["0", "2.5", "1e1", "10001", ""]) {
      assert.deepEqual(
        parseEmailAlerts(
          form({
            hasAbandonedCartReminders: "false",
            hasLowStockAlerts: "true",
            lowStockThreshold: level,
          }),
        ),
        { error: "Pick a stock level from 1 to 10,000." },
      );
    }
  });
});

describe("parseLineQuantityLimit", () => {
  test("leaves the limit alone when the form didn't include it", () => {
    assert.deepEqual(parseLineQuantityLimit(form({})), {});
  });

  test("reads the limit", () => {
    assert.deepEqual(
      parseLineQuantityLimit(form({ lineQuantityLimit: "10" })),
      { value: 10 },
    );
  });

  test("refuses a limit outside 1 to 99", () => {
    for (const limit of ["0", "2.5", "1e1", "100", ""]) {
      assert.deepEqual(
        parseLineQuantityLimit(form({ lineQuantityLimit: limit })),
        { error: "Pick a limit from 1 to 99." },
      );
    }
  });
});
