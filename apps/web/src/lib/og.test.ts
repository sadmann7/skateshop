import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  detectSatoriImageType,
  getStoreOgFontFamily,
  getStoreOgPalette,
  hasArabicScript,
  isAllowedOgImageUrl,
  splitRtlTokens,
  storeOgColors,
} from "./og-helpers.ts";

describe("getStoreOgPalette", () => {
  test("uses neutral store palette when accent is unset or inaccessible", () => {
    assert.equal(getStoreOgPalette(null).background, storeOgColors.background);
    assert.equal(
      getStoreOgPalette("#787878").background,
      storeOgColors.background,
    );
  });

  test("uses dark text and dark tile on yellow accent", () => {
    const palette = getStoreOgPalette("#FFC800");
    assert.equal(palette.background, "#FFC800");
    assert.equal(palette.foreground, "#0A0A0A");
    assert.equal(palette.tileBackground, "#0A0A0A");
    assert.equal(palette.tileForeground, "#FFC800");
  });

  test("uses white text and white tile on blue accent", () => {
    const palette = getStoreOgPalette("#1D4ED8");
    assert.equal(palette.background, "#1D4ED8");
    assert.equal(palette.foreground, "#FFFFFF");
    assert.equal(palette.tileBackground, "#FFFFFF");
    assert.equal(palette.tileForeground, "#1D4ED8");
  });

  test("uses a preset's own text color", () => {
    const palette = getStoreOgPalette("#FDC700");
    assert.equal(palette.background, "#FDC700");
    assert.equal(palette.foreground, "#733E0A");
  });
});

describe("Arabic OG helpers", () => {
  test("detects Arabic script and selects IBM Plex Sans Arabic", () => {
    assert.equal(hasArabicScript("ألواح صُنعت لدبي."), true);
    assert.equal(hasArabicScript("Decks pressed for street."), false);
    assert.match(
      getStoreOgFontFamily("ألواح صُنعت لدبي."),
      /^IBM Plex Sans Arabic,/,
    );
    assert.equal(getStoreOgFontFamily("Classic Deck"), "Geist");
  });

  test("splits trailing punctuation from Arabic words for Satori RTL rendering", () => {
    assert.deepEqual(splitRtlTokens("ألواح صُنعت لدبي."), [
      "ألواح",
      "صُنعت",
      "لدبي",
      ".",
    ]);
  });

  test("keeps runs of Latin words and digits together in reading order", () => {
    assert.deepEqual(splitRtlTokens("لوح Pro 2024 جديد"), [
      "لوح",
      "Pro 2024",
      "جديد",
    ]);
    assert.deepEqual(splitRtlTokens("لوح Pro 2024."), ["لوح", "Pro 2024", "."]);
    assert.deepEqual(splitRtlTokens("لوح Pro, Max جديد"), [
      "لوح",
      "Pro, Max",
      "جديد",
    ]);
  });
});

describe("OG image safety", () => {
  test("allows only configured Uploadthing https URLs without port or credentials", () => {
    assert.equal(
      isAllowedOgImageUrl("https://abc123.ufs.sh/f/logo.png", "ABC123"),
      true,
    );
    assert.equal(
      isAllowedOgImageUrl("https://abc123.ufs.sh/f/logo.png", null),
      false,
    );
    assert.equal(
      isAllowedOgImageUrl("https://other.ufs.sh/f/logo.png", "abc123"),
      false,
    );
    const withCredentials = new URL("https://abc123.ufs.sh/f/logo.png");
    withCredentials.username = "u";
    assert.equal(isAllowedOgImageUrl(withCredentials.href, "abc123"), false);
    assert.equal(
      isAllowedOgImageUrl("https://abc123.ufs.sh:8443/f/logo.png", "abc123"),
      false,
    );
    assert.equal(
      isAllowedOgImageUrl("http://127.0.0.1/logo.png", "abc123"),
      false,
    );
  });

  test("detects PNG and JPEG magic bytes and rejects other payloads", () => {
    assert.equal(
      detectSatoriImageType(
        new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      ),
      "image/png",
    );
    assert.equal(
      detectSatoriImageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])),
      "image/jpeg",
    );
    assert.equal(
      detectSatoriImageType(new Uint8Array([0x52, 0x49, 0x46, 0x46])),
      null,
    );
  });
});
