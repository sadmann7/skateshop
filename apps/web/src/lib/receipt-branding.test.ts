import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  getReceiptBrandingStatus,
  isPlatformColor,
} from "./receipt-branding.ts";

const store = {
  logo: "https://app.ufs.sh/f/logo.png",
  accentColor: "#1d4ed8",
};
const unbranded = { hasImage: false, hasPrimaryColor: false };

describe("getReceiptBrandingStatus", () => {
  test("copies the logo and accent to an account with no branding of its own", () => {
    assert.deepEqual(getReceiptBrandingStatus(store, unbranded), {
      status: "ready",
      copy: { logo: store.logo, primaryColor: "#1D4ED8" },
    });
  });

  test("never overwrites branding the owner set in Stripe", () => {
    assert.deepEqual(
      getReceiptBrandingStatus(store, { ...unbranded, hasPrimaryColor: true }),
      { status: "ready", copy: { logo: store.logo, primaryColor: null } },
    );
    assert.deepEqual(
      getReceiptBrandingStatus(store, { ...unbranded, hasImage: true }),
      { status: "ready", copy: { logo: null, primaryColor: "#1D4ED8" } },
    );
    assert.deepEqual(
      getReceiptBrandingStatus(store, {
        hasImage: true,
        hasPrimaryColor: true,
      }),
      { status: "set" },
    );
  });

  test("has nothing to copy without a logo or a readable accent", () => {
    assert.deepEqual(
      getReceiptBrandingStatus({ logo: null, accentColor: null }, unbranded),
      { status: "nothingToCopy" },
    );
    assert.deepEqual(
      getReceiptBrandingStatus(
        { logo: "/logo.png", accentColor: "#777777" },
        unbranded,
      ),
      { status: "nothingToCopy" },
    );
  });
});

describe("isPlatformColor", () => {
  test("counts a missing color or the platform's own as not the owner's", () => {
    assert.equal(isPlatformColor(null, "#09090b"), true);
    assert.equal(isPlatformColor("#09090B", "#09090b"), true);
    assert.equal(isPlatformColor("#1D4ED8", "#09090b"), false);
    assert.equal(isPlatformColor("#1D4ED8", null), false);
  });
});
