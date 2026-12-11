import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { getTrackingLink } from "./tracking.ts";

describe("getTrackingLink", () => {
  test("links UPS, USPS, FedEx and DHL numbers to their carrier", () => {
    assert.deepEqual(getTrackingLink("1Z999AA10123456784"), {
      carrier: "UPS",
      href: "https://www.ups.com/track?tracknum=1Z999AA10123456784",
    });
    assert.equal(
      getTrackingLink("9400 1000 0000 0000 0000 00")?.carrier,
      "USPS",
    );
    assert.equal(getTrackingLink("EC123456789US")?.carrier, "USPS");
    assert.equal(getTrackingLink("123456789012")?.carrier, "FedEx");
    assert.equal(getTrackingLink("9612019012345678901234")?.carrier, "FedEx");
    assert.equal(getTrackingLink("1234567890")?.carrier, "DHL");
    assert.equal(getTrackingLink("JJD000390007382591234")?.carrier, "DHL");
  });

  test("ignores spaces, dashes and case", () => {
    assert.equal(
      getTrackingLink(" 1z999-aa1-0123456784 ")?.href,
      "https://www.ups.com/track?tracknum=1Z999AA10123456784",
    );
  });

  test("leaves a number no carrier pattern matches unlinked", () => {
    assert.equal(getTrackingLink("PQ4F6P0712345670128001X"), null);
    assert.equal(getTrackingLink("ABC-123"), null);
    assert.equal(getTrackingLink(""), null);
  });
});
