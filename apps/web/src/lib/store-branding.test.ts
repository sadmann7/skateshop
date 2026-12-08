import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  cleanLocalizedTextMap,
  describeAccent,
  getAccentEdges,
  getStoreCoverText,
  getStoreThemeStyle,
  hasStoreAccent,
  minAccentContrast,
  normalizeHexColor,
  resolveAccentContrast,
  storeAccentPresets,
} from "./store-branding.ts";

describe("normalizeHexColor", () => {
  test("normalizes 3-digit and 6-digit hex inputs to uppercase", () => {
    assert.equal(normalizeHexColor("ffc800"), "#FFC800");
    assert.equal(normalizeHexColor(" #1d4ed8 "), "#1D4ED8");
    assert.equal(normalizeHexColor("#0a0"), "#00AA00");
  });

  test("rejects malformed hex strings", () => {
    for (const input of ["", "#", "#12", "#12345", "#GGGGGG", "yellow"]) {
      assert.equal(normalizeHexColor(input), null);
    }
  });
});

describe("resolveAccentContrast", () => {
  test("every preset meets WCAG AA contrast", () => {
    for (const preset of storeAccentPresets) {
      const result = resolveAccentContrast(preset.hex);
      assert.ok(result, `Expected ${preset.hex} to parse.`);
      assert.equal(
        result.isAccessible,
        true,
        `Expected ${preset.hex} to pass AA (${result.ratio}:1).`,
      );
      assert.ok(result.ratio >= minAccentContrast);
    }
  });

  test("picks dark ink for yellow and light ink for blue and red", () => {
    assert.equal(resolveAccentContrast("#FFC800")?.foreground, "#0A0A0A");
    assert.equal(resolveAccentContrast("#1D4ED8")?.foreground, "#FFFFFF");
    assert.equal(resolveAccentContrast("#E11D48")?.foreground, "#FFFFFF");
    assert.equal(resolveAccentContrast("#0A0A0A")?.foreground, "#FFFFFF");
  });

  test("refuses a mid-tone color that fails 4.5:1 on both inks and suggests a nearby accessible color", () => {
    const result = resolveAccentContrast("#787878");
    assert.ok(result);
    assert.equal(result.isAccessible, false);
    assert.ok(result.ratio < minAccentContrast);
    assert.ok(result.suggestion);

    const suggested = resolveAccentContrast(result.suggestion);
    assert.ok(suggested);
    assert.equal(suggested.isAccessible, true);

    const boundary = resolveAccentContrast("#006EFF");
    assert.ok(boundary);
    assert.equal(boundary.isAccessible, false);
    assert.ok(boundary.ratio < minAccentContrast);
  });
});

describe("getStoreThemeStyle", () => {
  test("falls back to the theme primary tokens when no accessible accent is set", () => {
    assert.deepEqual(getStoreThemeStyle(null), {
      "--store-accent": "var(--primary)",
      "--store-accent-foreground": "var(--primary-foreground)",
    });
    assert.deepEqual(getStoreThemeStyle("#787878"), {
      "--store-accent": "var(--primary)",
      "--store-accent-foreground": "var(--primary-foreground)",
    });
  });

  test("returns the accent, ink and per-mode edge for accessible colors", () => {
    assert.deepEqual(getStoreThemeStyle("#FFC800"), {
      "--store-accent": "#FFC800",
      "--store-accent-foreground": "#0A0A0A",
      "--store-accent-edge-light": "inset 0 0 0 1px rgb(0 0 0 / 12%)",
      "--store-accent-edge-dark": "none",
    });
    assert.deepEqual(getStoreThemeStyle("#1D4ED8"), {
      "--store-accent": "#1D4ED8",
      "--store-accent-foreground": "#FFFFFF",
      "--store-accent-edge-light": "none",
      "--store-accent-edge-dark": "inset 0 0 0 1px rgb(255 255 255 / 14%)",
    });
    assert.equal(hasStoreAccent("#FFC800"), true);
    assert.equal(hasStoreAccent("#787878"), false);
    assert.equal(hasStoreAccent(null), false);
  });
});

describe("getStoreCoverText", () => {
  test("picks the requested locale, then default locale, then store name and description", () => {
    const store = {
      name: "Rayo Skate",
      description: "Default description.",
      defaultLocale: "ar",
      coverHeadline: { ar: "ألواح صُنعت لدبي.", en: "Boards built for Dubai." },
      coverTagline: { ar: "تُشحن من دبي." },
    };

    assert.deepEqual(getStoreCoverText(store, "ar"), {
      headline: "ألواح صُنعت لدبي.",
      tagline: "تُشحن من دبي.",
    });
    assert.deepEqual(getStoreCoverText(store, "en"), {
      headline: "Boards built for Dubai.",
      tagline: "تُشحن من دبي.",
    });
    assert.deepEqual(
      getStoreCoverText(
        {
          name: "Plain Shop",
          description: "Boards and trucks.",
          defaultLocale: "en",
        },
        "en",
      ),
      {
        headline: "Plain Shop",
        tagline: "Boards and trucks.",
      },
    );
  });
});

describe("cleanLocalizedTextMap", () => {
  test("drops blank and disallowed locales and trims values", () => {
    assert.deepEqual(
      cleanLocalizedTextMap(
        { en: "  Hello world  ", es: "   ", fr: "Bonjour" },
        ["en", "es"],
        80,
      ),
      { en: "Hello world" },
    );
    assert.equal(cleanLocalizedTextMap({ en: "   " }, ["en"], 80), null);
  });
});

describe("getAccentEdges", () => {
  test("reports the low contrast that earns an accent its edge", () => {
    assert.deepEqual(getAccentEdges("#FFC800"), { onLight: 1.5, onDark: null });
    assert.deepEqual(getAccentEdges("#18181B"), { onLight: null, onDark: 1.1 });
    assert.deepEqual(getAccentEdges("#15803D"), {
      onLight: null,
      onDark: null,
    });
  });
});

function describeHex(hex: string) {
  const contrast = resolveAccentContrast(hex);
  assert.ok(contrast);
  return describeAccent(contrast);
}

describe("describeAccent", () => {
  test("tells sellers in plain words, without contrast ratios", () => {
    assert.equal(
      describeHex("#FF6B35"),
      "Black text is easy to read on it. On light pages, buttons get a thin outline so they stand out.",
    );
    assert.equal(
      describeHex("#18181B"),
      "White text is easy to read on it. On dark pages, buttons get a thin outline so they stand out.",
    );
    for (const hex of ["#FF6B35", "#18181B", "#15803D", "#1D4ED8"]) {
      assert.doesNotMatch(describeHex(hex), /\d:1|\d\.\d/);
    }
  });
});
