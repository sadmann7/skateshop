import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  describeDateFilter,
  getCurrentPeriod,
  getSalesRangeDescription,
} from "./sales-range.ts";

describe("describeDateFilter", () => {
  const zone = "America/New_York";

  test("names a whole month, one day, or a span", () => {
    assert.equal(
      describeDateFilter(
        new Date("2026-11-01T04:00:00Z"),
        new Date("2026-12-01T05:00:00Z"),
        zone,
      ),
      "in November 2026",
    );
    assert.equal(
      describeDateFilter(
        new Date("2026-12-05T05:00:00Z"),
        new Date("2026-12-06T05:00:00Z"),
        zone,
      ),
      "on Dec 5, 2026",
    );
    assert.equal(
      describeDateFilter(
        new Date("2026-11-03T05:00:00Z"),
        new Date("2026-11-10T05:00:00Z"),
        zone,
      ),
      "from Nov 3 to Nov 9, 2026",
    );
    assert.equal(
      describeDateFilter(
        new Date("2025-12-20T05:00:00Z"),
        new Date("2026-01-03T05:00:00Z"),
        zone,
      ),
      "from Dec 20, 2025 to Jan 2, 2026",
    );
  });
});

describe("last month", () => {
  test("reads as the month it covers", () => {
    assert.equal(
      getSalesRangeDescription("last-month", "2026-11-01"),
      "November 2026",
    );
    assert.equal(getCurrentPeriod("last-month"), "last month");
    assert.equal(getCurrentPeriod("30d"), "in the last 30 days");
  });
});
