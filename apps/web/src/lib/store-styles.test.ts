import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  getStoreForcedTheme,
  getStoreStyleAttributes,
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

describe("getStoreStyleAttributes", () => {
  const workshop = resolveStoreStyle({
    style: "workshop",
    colorMode: "system",
    accentStrength: null,
    headingFont: null,
    bodyFont: "newsreader",
  });

  test("names the style, fonts and accent strength", () => {
    assert.deepEqual(getStoreStyleAttributes(workshop, true), {
      "data-style": "workshop",
      "data-heading-font": "archivo",
      "data-body-font": "newsreader",
      "data-accent": "bold",
    });
  });

  test("keeps the accent off a store without one", () => {
    assert.equal(
      getStoreStyleAttributes(workshop, false)["data-accent"],
      "none",
    );
  });
});

describe("getStoreForcedTheme", () => {
  test("forces only a chosen light or dark mode", () => {
    assert.equal(getStoreForcedTheme("system"), undefined);
    assert.equal(getStoreForcedTheme("dark"), "dark");
  });
});
