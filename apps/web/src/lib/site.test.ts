import assert from "node:assert/strict";
import { describe, test } from "node:test";

import { getSiteUrl } from "./site.ts";

describe("getSiteUrl", () => {
  test("serves the root domain over https", () => {
    assert.equal(getSiteUrl("skateshop.dev").href, "https://skateshop.dev/");
  });

  test("falls back to the local dev server", () => {
    assert.equal(getSiteUrl(undefined).href, "http://localhost:3000/");
    assert.equal(getSiteUrl("localhost").href, "http://localhost:3000/");
  });
});
