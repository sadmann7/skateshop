import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { formatRetryAfter, getClientIp } from "./rate-limit.ts";

describe("getClientIp", () => {
  test("prefers the address Vercel sets, then the first forwarded one", () => {
    assert.equal(
      getClientIp(
        new Headers({
          "x-real-ip": "203.0.113.7",
          "x-forwarded-for": "1.1.1.1",
        }),
      ),
      "203.0.113.7",
    );
    assert.equal(
      getClientIp(new Headers({ "x-forwarded-for": "198.51.100.2, 10.0.0.1" })),
      "198.51.100.2",
    );
    assert.equal(getClientIp(new Headers()), "unknown");
  });
});

describe("formatRetryAfter", () => {
  test("rounds up to whole minutes", () => {
    assert.equal(formatRetryAfter(0), "a minute");
    assert.equal(formatRetryAfter(61), "2 minutes");
  });
});
