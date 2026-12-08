import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  isStoreBodyFont,
  isStoreHeadingFont,
  isStoreStyle,
  resolveStoreStyle,
} from "./store-styles.ts";

describe("resolveStoreStyle", () => {
  test("fills each unset choice from the style", () => {
    assert.deepEqual(
      resolveStoreStyle({
        style: "workshop",
        colorMode: "system",
        accentStrength: null,
        headingFont: null,
        bodyFont: null,
      }),
      {
        style: "workshop",
        colorMode: "system",
        accentStrength: "bold",
        headingFont: "archivo",
        bodyFont: "geist",
      },
    );
  });

  test("keeps the owner's choices over the style", () => {
    assert.deepEqual(
      resolveStoreStyle({
        style: "zine",
        colorMode: "dark",
        accentStrength: "tint",
        headingFont: "geist_mono",
        bodyFont: "newsreader",
      }),
      {
        style: "zine",
        colorMode: "dark",
        accentStrength: "tint",
        headingFont: "geist_mono",
        bodyFont: "newsreader",
      },
    );
  });
});

describe("style guards", () => {
  test("accept only the offered values", () => {
    assert.equal(isStoreStyle("soft"), true);
    assert.equal(isStoreStyle("brutal"), false);
    assert.equal(isStoreHeadingFont("archivo"), true);
    assert.equal(isStoreBodyFont("archivo"), false);
    assert.equal(isStoreBodyFont("instrument_serif"), false);
  });
});
