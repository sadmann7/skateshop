import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  cleanLocalizedTextMap,
  describeAccent,
  getAccentEdges,
  getFadedAccentInk,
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
    assert.deepEqual(getStoreThemeStyle(null, "light"), {
      "--store-accent": "var(--primary)",
      "--store-accent-foreground": "var(--primary-foreground)",
      "--store-accent-hover": "var(--primary)",
      "--store-accent-edge": "0 0 #0000",
      "--store-cover-body":
        "color-mix(in srgb, var(--primary-foreground) 88%, var(--primary))",
      "--store-header-muted":
        "color-mix(in srgb, var(--primary-foreground) 76%, var(--primary))",
    });
    assert.deepEqual(getStoreThemeStyle("#787878", "dark"), {
      "--store-accent": "var(--primary)",
      "--store-accent-foreground": "var(--primary-foreground)",
      "--store-accent-hover": "var(--primary)",
      "--store-accent-edge": "0 0 #0000",
      "--store-cover-body":
        "color-mix(in srgb, var(--primary-foreground) 88%, var(--primary))",
      "--store-header-muted":
        "color-mix(in srgb, var(--primary-foreground) 76%, var(--primary))",
    });
  });

  test("returns the accent, ink and per-mode edge for accessible colors", () => {
    const yellow = {
      "--store-accent": "#FFC800",
      "--store-accent-foreground": "#0A0A0A",
      "--store-accent-hover": "#EBB901",
      "--store-cover-body": "#272109",
      "--store-header-muted": "#453808",
    };
    assert.deepEqual(getStoreThemeStyle("#FFC800", "light"), {
      ...yellow,
      "--store-accent-edge": "inset 0 0 0 1px oklch(0 0 0 / 12%)",
    });
    assert.deepEqual(getStoreThemeStyle("#FFC800", "dark"), {
      ...yellow,
      "--store-accent-edge": "0 0 #0000",
    });
    assert.equal(hasStoreAccent("#FFC800"), true);
    assert.equal(hasStoreAccent("#787878"), false);
    assert.equal(hasStoreAccent(null), false);
  });
});

function getContrast(first: string, second: string) {
  const [lighter, darker] = [first, second]
    .map((hex) => {
      const [r, g, b] = [1, 3, 5].map((start) => {
        const channel = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
        return channel <= 0.04045
          ? channel / 12.92
          : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
    })
    .sort((a, b) => b - a);
  return (lighter! + 0.05) / (darker! + 0.05);
}

const channels = Array.from({ length: 18 }, (_, index) => index * 15);
const accents = channels.flatMap((r) =>
  channels.flatMap((g) => channels.map((b) => [r, g, b])),
);
const sampledAccents = [
  ...storeAccentPresets.map(({ hex }) => hex),
  ...accents.map(
    (rgb) =>
      `#${rgb.map((value) => value.toString(16).padStart(2, "0")).join("")}`,
  ),
];

describe("getFadedAccentInk", () => {
  test("keeps 4.5:1 on every accent that passes with full ink", () => {
    for (const hex of sampledAccents) {
      if (!hasStoreAccent(hex)) continue;
      const ratio = getContrast(getFadedAccentInk(hex, 60), hex);
      assert.ok(ratio >= minAccentContrast, `${hex} gets ${ratio}:1.`);
    }
  });

  test("keeps text at 4.5:1 on every accent, in both themes and on hover", () => {
    for (const hex of sampledAccents) {
      if (!hasStoreAccent(hex)) continue;
      for (const theme of ["light", "dark"] as const) {
        const style = getStoreThemeStyle(hex, theme);
        for (const [text, background] of [
          ["--store-accent-foreground", "--store-accent"],
          ["--store-accent-foreground", "--store-accent-hover"],
          ["--store-cover-body", "--store-accent"],
          ["--store-header-muted", "--store-accent"],
        ] as const) {
          const ratio = getContrast(style[text]!, style[background]!);
          assert.ok(
            ratio >= minAccentContrast,
            `${text} on ${background} for ${hex} in ${theme}: ${ratio}:1.`,
          );
        }
      }
    }
  });

  test("is clearly dimmer than typed text on black", () => {
    const typed = getContrast("#FFFFFF", "#18181B");
    const placeholder = getContrast(
      getFadedAccentInk("#18181B", 60),
      "#18181B",
    );
    assert.ok(placeholder < typed / 2);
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
    assert.deepEqual(getAccentEdges("#1A1A1A"), { onLight: null, onDark: 1.1 });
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
      describeHex("#1A1A1A"),
      "White text is easy to read on it. On dark pages, buttons get a thin outline so they stand out.",
    );
    assert.equal(
      describeHex("#18181B"),
      "Easy to read in both themes. Dark pages use #E4E4E7.",
    );
    for (const hex of ["#FF6B35", "#18181B", "#15803D", "#1D4ED8"]) {
      assert.doesNotMatch(describeHex(hex), /\d:1|\d\.\d/);
    }
  });
});
