import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { getStoreThemeStyle } from "./store-branding.ts";

const themes = ["light", "dark"] as const;
type Theme = (typeof themes)[number];
type Rgb = [number, number, number];

// primary and primary-foreground from https://github.com/shadcn-ui/ui/blob/7d685c2bd1f478c9227ccf762c5724d98d15bbcd/apps/v4/registry/themes.ts
const shadcnThemes: Record<string, Record<Theme, [string, string]>> = {
  "#18181B": {
    light: ["oklch(0.21 0.006 285.885)", "oklch(0.985 0 0)"],
    dark: ["oklch(0.92 0.004 286.32)", "oklch(0.21 0.006 285.885)"],
  },
  "#FDC700": {
    light: ["oklch(0.852 0.199 91.936)", "oklch(0.421 0.095 57.708)"],
    dark: ["oklch(0.795 0.184 86.047)", "oklch(0.421 0.095 57.708)"],
  },
  "#1447E6": {
    light: ["oklch(0.488 0.243 264.376)", "oklch(0.97 0.014 254.604)"],
    dark: ["oklch(0.424 0.199 265.638)", "oklch(0.97 0.014 254.604)"],
  },
  "#008236": {
    light: ["oklch(0.527 0.154 150.069)", "oklch(0.982 0.018 155.826)"],
    dark: ["oklch(0.448 0.119 151.328)", "oklch(0.982 0.018 155.826)"],
  },
  "#C10007": {
    light: ["oklch(0.505 0.213 27.518)", "oklch(0.971 0.013 17.38)"],
    dark: ["oklch(0.444 0.177 26.899)", "oklch(0.971 0.013 17.38)"],
  },
};

function toRgb(oklch: string): Rgb {
  const [lightness, chroma, hue] = oklch.match(/[\d.]+/g)!.map(Number);
  const angle = (hue! * Math.PI) / 180;
  const a = chroma! * Math.cos(angle);
  const b = chroma! * Math.sin(angle);
  const l = (lightness! + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (lightness! - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (lightness! - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const linear = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
  return linear.map((value) => {
    const clipped = Math.min(1, Math.max(0, value));
    return clipped <= 0.0031308
      ? clipped * 12.92
      : 1.055 * clipped ** (1 / 2.4) - 0.055;
  }) as Rgb;
}

function toHex(rgb: Rgb) {
  return `#${rgb
    .map((value) =>
      Math.round(value * 255)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`.toUpperCase();
}

function getLuminance(rgb: Rgb) {
  const [r, g, b] = rgb.map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

function getContrast(first: Rgb, second: Rgb) {
  const [darker, lighter] = [getLuminance(first), getLuminance(second)].sort(
    (a, b) => a - b,
  );
  return (lighter! + 0.05) / (darker! + 0.05);
}

function blend(over: Rgb, under: Rgb, opacity: number) {
  return over.map(
    (value, index) => value * opacity + under[index]! * (1 - opacity),
  ) as Rgb;
}

test("every accent preset uses shadcn's colors in light and dark", () => {
  for (const [hex, pairs] of Object.entries(shadcnThemes)) {
    for (const theme of themes) {
      const style = getStoreThemeStyle(hex, theme);
      assert.deepEqual(
        [style["--store-accent"], style["--store-accent-foreground"]],
        pairs[theme].map((color) => toHex(toRgb(color))),
        `${hex} in ${theme}`,
      );
    }
  }
});

function readTokens(selector: string) {
  const css = readFileSync(
    new URL("../../../../packages/ui/src/styles/globals.css", import.meta.url),
    "utf8",
  );
  const block = css.split(`\n${selector} {`)[1]!.split("\n}")[0]!;
  return Object.fromEntries(
    [...block.matchAll(/--([\w-]+): (oklch\([^/;]+\));/g)].map((match) => [
      match[1]!,
      toRgb(match[2]!),
    ]),
  );
}

const tokens = { light: readTokens(":root"), dark: readTokens(".dark") };

for (const theme of themes) {
  test(`the ${theme} theme keeps muted text, errors and focus rings readable`, () => {
    const colors = tokens[theme];
    for (const surface of ["background", "card", "popover", "muted"]) {
      const ground = colors[surface]!;
      const muted = getContrast(colors["muted-foreground"]!, ground);
      assert.ok(muted >= 4.5, `muted text on ${surface}: ${muted}:1`);
      const ring = getContrast(blend(colors.ring!, ground, 0.5), ground);
      assert.ok(ring >= 3, `focus ring on ${surface}: ${ring}:1`);
    }
    for (const surface of ["background", "card"]) {
      const tint = blend(colors.destructive!, colors[surface]!, 0.1);
      const error = getContrast(colors.destructive!, tint);
      assert.ok(error >= 4.5, `error text on ${surface}: ${error}:1`);
    }
  });
}
