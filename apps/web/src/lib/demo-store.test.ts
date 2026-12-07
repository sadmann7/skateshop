import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { getDemoStoreMode, isDemoCheckoutBlocked } from "./demo-store.ts";

const demoStore = { isDemo: true };
const sellerStore = { isDemo: false };

describe("getDemoStoreMode", () => {
  test("shows the banner on demo stores only", () => {
    assert.equal(getDemoStoreMode(sellerStore, false), null);
    assert.equal(getDemoStoreMode(sellerStore, true), null);
    assert.equal(getDemoStoreMode(demoStore, false), "test");
    assert.equal(getDemoStoreMode(demoStore, true), "live");
  });
});

describe("isDemoCheckoutBlocked", () => {
  test("blocks demo stores with live keys and nothing else", () => {
    assert.equal(isDemoCheckoutBlocked(demoStore, true), true);
    assert.equal(isDemoCheckoutBlocked(demoStore, false), false);
    assert.equal(isDemoCheckoutBlocked(sellerStore, true), false);
    assert.equal(isDemoCheckoutBlocked(sellerStore, false), false);
  });
});
