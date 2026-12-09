import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  followsStoreStyle,
  getStoreForcedTheme,
  getStoreStyleAttributes,
  isStoreBodyFont,
  isStoreHeadingFont,
  isStoreStyle,
  normalizeStoreStyle,
  resolveStoreStyle,
  type StoreStyleSettings,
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

const plain: StoreStyleSettings = {
  style: "plain",
  colorMode: "system",
  accentStrength: null,
  headingFont: null,
  bodyFont: null,
};

describe("followsStoreStyle", () => {
  test("follows the style when the pick is null or the style's own", () => {
    assert.equal(followsStoreStyle(plain, "headingFont"), true);
    assert.equal(
      followsStoreStyle({ ...plain, headingFont: "geist" }, "headingFont"),
      true,
    );
  });

  test("counts any other pick as a change", () => {
    assert.equal(
      followsStoreStyle(
        { ...plain, headingFont: "instrument_serif" },
        "headingFont",
      ),
      false,
    );
    assert.equal(
      followsStoreStyle(
        { ...plain, style: "zine", headingFont: "geist" },
        "headingFont",
      ),
      false,
    );
  });
});

describe("normalizeStoreStyle", () => {
  test("saves the style's own picks as null", () => {
    assert.deepEqual(
      normalizeStoreStyle({
        ...plain,
        accentStrength: "standard",
        headingFont: "geist",
        bodyFont: "geist",
      }),
      plain,
    );
  });

  test("keeps picks that differ from the style", () => {
    const settings: StoreStyleSettings = {
      ...plain,
      accentStrength: "bold",
      headingFont: "instrument_serif",
      bodyFont: "newsreader",
    };
    assert.deepEqual(normalizeStoreStyle(settings), settings);
  });

  test("lets a kept pick follow a new style that uses it", () => {
    const switched = normalizeStoreStyle({
      ...plain,
      style: "zine",
      headingFont: "instrument_serif",
      bodyFont: "newsreader",
    });
    assert.equal(switched.headingFont, null);
    assert.equal(switched.bodyFont, "newsreader");
    assert.equal(resolveStoreStyle(switched).headingFont, "instrument_serif");
  });

  test("keeps fields outside the style settings", () => {
    assert.equal(
      normalizeStoreStyle({ ...plain, accentColor: "#1D4ED8" }).accentColor,
      "#1D4ED8",
    );
  });
});
