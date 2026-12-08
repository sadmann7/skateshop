import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  defaultTaxCode,
  getStripeTaxStatus,
  getTaxBehavior,
  isTaxCode,
} from "./tax.ts";

describe("getStripeTaxStatus", () => {
  test("is ready only with an active setup and a registration", () => {
    assert.equal(getStripeTaxStatus({ status: "active" }, 1), "ready");
    assert.equal(getStripeTaxStatus({ status: "active" }, 0), "needsSetup");
    assert.equal(getStripeTaxStatus({ status: "pending" }, 2), "needsSetup");
  });
});

describe("getTaxBehavior", () => {
  test("adds tax on top in USD and CAD and keeps it inside other prices", () => {
    assert.equal(getTaxBehavior("usd"), "exclusive");
    assert.equal(getTaxBehavior("cad"), "exclusive");
    assert.equal(getTaxBehavior("eur"), "inclusive");
    assert.equal(getTaxBehavior("gbp"), "inclusive");
  });
});

describe("isTaxCode", () => {
  test("accepts only the codes the settings offer", () => {
    assert.equal(isTaxCode(defaultTaxCode), true);
    assert.equal(isTaxCode("txcd_00000000"), false);
    assert.equal(isTaxCode(null), false);
  });
});
