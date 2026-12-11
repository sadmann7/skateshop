import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { getTrackingLink } from "./tracking.ts";

describe("getTrackingLink", () => {
  test("links numbers that name their carrier, for any store", () => {
    for (const country of ["us", "de"]) {
      assert.deepEqual(getTrackingLink("1Z999AA10123456784", country), {
        carrier: "UPS",
        href: "https://www.ups.com/track?tracknum=1Z999AA10123456784",
      });
      assert.equal(
        getTrackingLink("9400 1000 0000 0000 0000 00", country)?.carrier,
        "USPS",
      );
      assert.equal(getTrackingLink("EC123456789US", country)?.carrier, "USPS");
      assert.equal(
        getTrackingLink("9612019012345678901234", country)?.carrier,
        "FedEx",
      );
      assert.equal(
        getTrackingLink("JJD000390007382591234", country)?.carrier,
        "DHL",
      );
    }
  });

  test("links digits-only FedEx and DHL numbers for US stores only", () => {
    assert.equal(getTrackingLink("123456789012", "us")?.carrier, "FedEx");
    assert.equal(getTrackingLink("1234567890", "us")?.carrier, "DHL");
    assert.equal(getTrackingLink("123456789012", "de"), null);
    assert.equal(getTrackingLink("1234567890", "es"), null);
  });

  test("ignores spaces, dashes and case", () => {
    assert.equal(
      getTrackingLink(" 1z999-aa1-0123456784 ", "us")?.href,
      "https://www.ups.com/track?tracknum=1Z999AA10123456784",
    );
  });

  test("leaves a number no carrier pattern matches unlinked", () => {
    assert.equal(getTrackingLink("PQ4F6P0712345670128001X", "es"), null);
    assert.equal(getTrackingLink("ABC-123", "us"), null);
    assert.equal(getTrackingLink("", "us"), null);
  });
});
