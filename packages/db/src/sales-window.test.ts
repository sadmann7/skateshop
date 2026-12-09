import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { getSalesWindow } from "./sales-window.ts";

describe("getSalesWindow", () => {
  test("covers last calendar month in the owner's time zone", () => {
    const window = getSalesWindow(
      "last-month",
      new Date("2026-12-01T03:00:00Z"),
      "America/New_York",
    );
    assert.deepEqual(
      [window.firstDay, window.lastDay, window.unit],
      ["2026-10-01", "2026-10-31", "day"],
    );
    assert.deepEqual(
      [window.start, window.end],
      [new Date("2026-10-01T04:00:00Z"), new Date("2026-11-01T04:00:00Z")],
    );
    assert.deepEqual(
      [window.previousStart, window.previousEnd],
      [new Date("2026-09-01T04:00:00Z"), new Date("2026-10-01T04:00:00Z")],
    );
    assert.equal(window.buckets.length, 31);
    assert.deepEqual(window.buckets.at(-1), {
      key: "2026-10-31",
      previousKey: null,
    });
  });

  test("ends a rolling range at the end of the owner's today", () => {
    const window = getSalesWindow(
      "7d",
      new Date("2026-12-06T02:00:00Z"),
      "America/Los_Angeles",
    );
    assert.deepEqual(
      [window.firstDay, window.lastDay],
      ["2026-11-29", "2026-12-05"],
    );
    assert.deepEqual(
      [window.start, window.end, window.previousStart],
      [
        new Date("2026-11-29T08:00:00Z"),
        new Date("2026-12-06T08:00:00Z"),
        new Date("2026-11-22T08:00:00Z"),
      ],
    );
    assert.deepEqual(window.buckets[0], {
      key: "2026-11-29",
      previousKey: "2026-11-22",
    });
  });

  test("keeps UTC when no time zone is given", () => {
    const window = getSalesWindow("12m", new Date("2026-12-06T15:00:00Z"));
    assert.deepEqual(
      [window.start, window.end, window.buckets[0]],
      [
        new Date("2026-01-01T00:00:00Z"),
        new Date("2026-12-07T00:00:00Z"),
        { key: "2026-01", previousKey: "2025-01" },
      ],
    );
  });
});
