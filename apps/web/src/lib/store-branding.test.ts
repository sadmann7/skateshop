import assert from "node:assert/strict";
import { describe, test } from "node:test";

import {
  cleanLocalizedTextMap,
  describeAccent,
  getAccentEdges,
  getBaseColorHex,
  getBaseColorTones,
  getFadedAccentInk,
  getStoreBaseColor,
  getStoreThemeStyle,
  hasStoreAccent,
  minAccentContrast,
  normalizeHexColor,
  resolveAccentContrast,
  storeBaseColors,
} from "./store-branding.ts";

const formerPresets = [
  "#0A0A0A",
  "#18181B",
  "#FFC800",
  "#FDC700",
  "#1D4ED8",
  "#1447E6",
  "#059669",
  "#008236",
  "#E11D48",
  "#C10007",
  "#F97316",
];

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
      ...getBaseColorTones(null),
      "--store-accent": "var(--primary)",
      "--store-accent-foreground": "var(--primary-foreground)",
      "--store-accent-edge-light": "0 0 #0000",
      "--store-accent-edge-dark": "0 0 #0000",
      "--store-cover-body":
        "color-mix(in srgb, var(--primary-foreground) 88%, var(--primary))",
      "--store-header-hover":
        "color-mix(in srgb, var(--primary-foreground) 8%, var(--primary))",
      "--store-header-muted":
        "color-mix(in srgb, var(--primary-foreground) 76%, var(--primary))",
    });
    assert.deepEqual(getStoreThemeStyle("#787878"), {
      ...getBaseColorTones(null),
      "--store-accent": "var(--primary)",
      "--store-accent-foreground": "var(--primary-foreground)",
      "--store-accent-edge-light": "0 0 #0000",
      "--store-accent-edge-dark": "0 0 #0000",
      "--store-cover-body":
        "color-mix(in srgb, var(--primary-foreground) 88%, var(--primary))",
      "--store-header-hover":
        "color-mix(in srgb, var(--primary-foreground) 8%, var(--primary))",
      "--store-header-muted":
        "color-mix(in srgb, var(--primary-foreground) 76%, var(--primary))",
    });
  });

  test("returns the accent, ink and per-mode edge for accessible colors", () => {
    assert.deepEqual(getStoreThemeStyle("#FFC800"), {
      ...getBaseColorTones(null),
      "--store-accent": "#FFC800",
      "--store-accent-foreground": "#0A0A0A",
      "--store-accent-edge-light": "inset 0 0 0 1px oklch(0 0 0 / 12%)",
      "--store-accent-edge-dark": "0 0 #0000",
      "--store-cover-body": "#272109",
      "--store-header-hover": "#EBB901",
      "--store-header-muted": "#453808",
    });
    assert.deepEqual(getStoreThemeStyle("#1D4ED8"), {
      ...getBaseColorTones(null),
      "--store-accent": "#1D4ED8",
      "--store-accent-foreground": "#FFFFFF",
      "--store-accent-edge-light": "0 0 #0000",
      "--store-accent-edge-dark": "inset 0 0 0 1px oklch(1 0 0 / 14%)",
      "--store-cover-body": "#E4EAFA",
      "--store-header-hover": "#2F5CDB",
      "--store-header-muted": "#C9D5F6",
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
  ...formerPresets,
  ...accents.map(
    (rgb) =>
      `#${rgb.map((value) => value.toString(16).padStart(2, "0")).join("")}`,
  ),
];

describe("getBaseColorTones", () => {
  test("keeps text at 4.5:1 on every base color, in light and dark", () => {
    for (const baseColor of storeBaseColors) {
      const tones = getBaseColorTones(baseColor);
      for (const [text, ground] of [
        [600, 50],
        [600, 100],
        [50, 900],
        [400, 950],
        [400, 800],
        [900, 200],
      ]) {
        const ratio = getContrast(
          tones[`--tone-${text}`]!,
          tones[`--tone-${ground}`]!,
        );
        assert.ok(
          ratio >= minAccentContrast,
          `${baseColor} ${text} on ${ground}: ${ratio}:1.`,
        );
      }
    }
  });

  test("reads a base color from its hex, and never from a former preset", () => {
    for (const baseColor of storeBaseColors) {
      const hex = getBaseColorHex(baseColor);
      assert.equal(getStoreBaseColor(hex), baseColor);
      assert.equal(getStoreThemeStyle(hex)["--store-accent"], "var(--primary)");
    }
    for (const hex of formerPresets) {
      assert.equal(getStoreBaseColor(hex), null);
      assert.equal(getStoreThemeStyle(hex)["--store-accent"], hex);
    }
  });
});

describe("getFadedAccentInk", () => {
  test("keeps 4.5:1 on every accent that passes with full ink", () => {
    for (const hex of sampledAccents) {
      if (!hasStoreAccent(hex)) continue;
      const ratio = getContrast(getFadedAccentInk(hex, 60), hex);
      assert.ok(ratio >= minAccentContrast, `${hex} gets ${ratio}:1.`);
    }
  });

  test("keeps the cover tagline and header links at 4.5:1 on every accent", () => {
    for (const hex of sampledAccents) {
      if (!hasStoreAccent(hex)) continue;
      const style = getStoreThemeStyle(hex);
      for (const name of ["--store-cover-body", "--store-header-muted"]) {
        const ratio = getContrast(style[name]!, hex);
        assert.ok(ratio >= minAccentContrast, `${name} on ${hex}: ${ratio}:1.`);
      }
    }
  });

  test("keeps header links at 4.5:1 while hovered on every accent", () => {
    for (const hex of sampledAccents) {
      const contrast = resolveAccentContrast(hex);
      if (!contrast?.isAccessible) continue;
      const hover = getStoreThemeStyle(hex)["--store-header-hover"]!;
      const ratio = getContrast(contrast.foreground, hover);
      assert.ok(ratio >= minAccentContrast, `${hex} gets ${ratio}:1.`);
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
