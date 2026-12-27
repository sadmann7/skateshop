import type * as React from "react";

export type AccentTheme = "light" | "dark";

interface AccentColors {
  hex: string;
  foreground: string;
}

export interface AccentPreset extends AccentColors {
  label: string;
  dark: AccentColors;
}

// Each pair is a theme's primary colors from shadcn/ui's registry/themes.ts, where Black is Zinc.
export const storeAccentPresets: readonly AccentPreset[] = [
  {
    label: "Black",
    hex: "#18181B",
    foreground: "#FAFAFA",
    dark: { hex: "#E4E4E7", foreground: "#18181B" },
  },
  {
    label: "Yellow",
    hex: "#FDC700",
    foreground: "#733E0A",
    dark: { hex: "#F0B100", foreground: "#733E0A" },
  },
  {
    label: "Blue",
    hex: "#1447E6",
    foreground: "#EFF6FF",
    dark: { hex: "#193CB8", foreground: "#EFF6FF" },
  },
  {
    label: "Green",
    hex: "#008236",
    foreground: "#F0FDF4",
    dark: { hex: "#016630", foreground: "#F0FDF4" },
  },
  {
    label: "Red",
    hex: "#C10007",
    foreground: "#FEF2F2",
    dark: { hex: "#9F0712", foreground: "#FEF2F2" },
  },
];

const defaultStoreAccent = "var(--primary)";
const defaultStoreAccentForeground = "var(--primary-foreground)";

export const storeLogoTypes = ["image/png", "image/jpeg"] as const;

export const storeCoverTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
] as const;

export const maxStoreLogoBytes = 2 * 1024 * 1024;
export const maxStoreCoverBytes = 4 * 1024 * 1024;
export const maxCoverTaglineLength = 160;
export const minAccentContrast = 4.5;
export const minAccentEdgeContrast = 3;
const coverBodyInkPercent = 88;
const headerMutedInkPercent = 76;
const hoverMix = 0.08;

const darkInk = "#0A0A0A";
const lightInk = "#FFFFFF";
// "none" would void a whole box-shadow list, focus ring included.
const noAccentEdge = "0 0 #0000";
const lightAccentEdge = "inset 0 0 0 1px oklch(0 0 0 / 12%)";
const darkAccentEdge = "inset 0 0 0 1px oklch(1 0 0 / 14%)";
const hexPattern = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

function parseHexRgb(hex: string): [number, number, number] | null {
  const normalized = normalizeHexColor(hex);
  if (!normalized) return null;
  return [
    Number.parseInt(normalized.slice(1, 3), 16),
    Number.parseInt(normalized.slice(3, 5), 16),
    Number.parseInt(normalized.slice(5, 7), 16),
  ];
}

function toHexChannel(value: number) {
  return Math.max(0, Math.min(255, Math.round(value)))
    .toString(16)
    .padStart(2, "0")
    .toUpperCase();
}

function toRelativeLuminance([r, g, b]: [number, number, number]) {
  const linear = [r, g, b].map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!;
}

function contrastBetween(l1: number, l2: number) {
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function getHexLuminance(hex: string) {
  return toRelativeLuminance(parseHexRgb(hex)!);
}

const darkInkLuminance = toRelativeLuminance([10, 10, 10]);
const lightInkLuminance = 1;
const darkGroundLuminance = toRelativeLuminance([9, 9, 11]);

export function normalizeHexColor(value: string): string | null {
  const trimmed = value.trim();
  const prefixed = trimmed.startsWith("#") ? trimmed : `#${trimmed}`;
  const match = hexPattern.exec(prefixed);
  if (!match?.[1]) return null;
  const digits = match[1];
  if (digits.length === 3) {
    return `#${digits[0]}${digits[0]}${digits[1]}${digits[1]}${digits[2]}${digits[2]}`.toUpperCase();
  }
  return `#${digits}`.toUpperCase();
}

export interface AccentContrast {
  hex: string;
  foreground: string;
  tone: "dark" | "light";
  ratio: number;
  isAccessible: boolean;
  suggestion: string | null;
}

function rgbToHex([r, g, b]: [number, number, number]) {
  return `#${toHexChannel(r)}${toHexChannel(g)}${toHexChannel(b)}`;
}

function mixRgb(
  from: [number, number, number],
  to: [number, number, number],
  amount: number,
): [number, number, number] {
  return [
    from[0] + (to[0] - from[0]) * amount,
    from[1] + (to[1] - from[1]) * amount,
    from[2] + (to[2] - from[2]) * amount,
  ];
}

function findAccessibleSuggestion(rgb: [number, number, number]): string {
  for (let step = 1; step <= 40; step++) {
    const amount = step * 0.025;
    const darker = mixRgb(rgb, [0, 0, 0], amount);
    if (
      contrastBetween(toRelativeLuminance(darker), lightInkLuminance) >=
      minAccentContrast
    ) {
      return rgbToHex(darker);
    }
    const lighter = mixRgb(rgb, [255, 255, 255], amount);
    if (
      contrastBetween(toRelativeLuminance(lighter), darkInkLuminance) >=
      minAccentContrast
    ) {
      return rgbToHex(lighter);
    }
  }
  return darkInk;
}

function getInk(hex: string) {
  const luminance = getHexLuminance(hex);
  return contrastBetween(luminance, darkInkLuminance) >=
    contrastBetween(luminance, lightInkLuminance)
    ? darkInk
    : lightInk;
}

function findAccentPreset(hex: string) {
  return storeAccentPresets.find((preset) => preset.hex === hex);
}

export function resolveAccentContrast(
  value: string,
  theme: AccentTheme = "light",
): AccentContrast | null {
  const savedHex = normalizeHexColor(value);
  if (!savedHex) return null;
  const preset = findAccentPreset(savedHex);
  const { hex, foreground } = (theme === "dark" ? preset?.dark : preset) ?? {
    hex: savedHex,
    foreground: getInk(savedHex),
  };
  const rgb = parseHexRgb(hex)!;
  const luminance = toRelativeLuminance(rgb);
  const inkLuminance = getHexLuminance(foreground);
  const ratio = contrastBetween(luminance, inkLuminance);
  const isAccessible = ratio >= minAccentContrast;

  return {
    hex,
    foreground,
    tone: inkLuminance < luminance ? "dark" : "light",
    ratio: Math.floor(ratio * 10) / 10,
    isAccessible,
    suggestion: isAccessible ? null : findAccessibleSuggestion(rgb),
  };
}

export function hasStoreAccent(accentColor: string | null | undefined) {
  return Boolean(
    accentColor && resolveAccentContrast(accentColor)?.isAccessible,
  );
}

export function getStoreThemeStyle(
  accentColor: string | null | undefined,
  theme: AccentTheme,
): Record<string, string> {
  const contrast = accentColor
    ? resolveAccentContrast(accentColor, theme)
    : null;
  if (!accentColor || !contrast?.isAccessible) {
    return {
      "--store-accent": defaultStoreAccent,
      "--store-accent-foreground": defaultStoreAccentForeground,
      "--store-accent-hover": defaultStoreAccent,
      "--store-accent-edge": noAccentEdge,
      "--store-cover-body": `color-mix(in srgb, ${defaultStoreAccentForeground} ${coverBodyInkPercent}%, ${defaultStoreAccent})`,
      "--store-header-muted": `color-mix(in srgb, ${defaultStoreAccentForeground} ${headerMutedInkPercent}%, ${defaultStoreAccent})`,
    };
  }
  const edges = getAccentEdges(accentColor);
  const edge =
    theme === "dark"
      ? edges?.onDark && darkAccentEdge
      : edges?.onLight && lightAccentEdge;

  return {
    "--store-accent": contrast.hex,
    "--store-accent-foreground": contrast.foreground,
    "--store-accent-hover": getAccentHover(contrast),
    "--store-accent-edge": edge || noAccentEdge,
    "--store-cover-body": getFadedAccentInk(
      accentColor,
      coverBodyInkPercent,
      theme,
    ),
    "--store-header-muted": getFadedAccentInk(
      accentColor,
      headerMutedInkPercent,
      theme,
    ),
  };
}

function getDeclarations(style: Record<string, string>) {
  return Object.entries(style)
    .map(([name, value]) => `${name}:${value};`)
    .join("");
}

export function getStoreAccentCss(accentColor: string | null | undefined) {
  const light = getDeclarations(getStoreThemeStyle(accentColor, "light"));
  const dark = getDeclarations(getStoreThemeStyle(accentColor, "dark"));
  return `:root{${light}}.dark{${dark}}`;
}

export const accentSwatchClassName =
  "bg-(--swatch) text-(--swatch-ink) dark:bg-(--swatch-dark) dark:text-(--swatch-dark-ink)";

export function getAccentSwatchStyle(accentColor: string | null) {
  const light = getStoreThemeStyle(accentColor, "light");
  const dark = getStoreThemeStyle(accentColor, "dark");
  return {
    "--swatch": light["--store-accent"],
    "--swatch-ink": light["--store-accent-foreground"],
    "--swatch-dark": dark["--store-accent"],
    "--swatch-dark-ink": dark["--store-accent-foreground"],
  } as React.CSSProperties;
}

function getAccentHover({ hex, foreground, tone }: AccentContrast) {
  const accent = parseHexRgb(hex)!;
  const ink = parseHexRgb(foreground)!;
  const towardInk = rgbToHex(mixRgb(accent, ink, hoverMix));
  const isReadable =
    contrastBetween(getHexLuminance(towardInk), toRelativeLuminance(ink)) >=
    minAccentContrast;
  if (isReadable) return towardInk;
  return rgbToHex(
    mixRgb(accent, tone === "dark" ? [255, 255, 255] : [0, 0, 0], hoverMix),
  );
}

export function getFadedAccentInk(
  accentColor: string,
  minInkPercent: number,
  theme: AccentTheme = "light",
) {
  const contrast = resolveAccentContrast(accentColor, theme);
  if (!contrast?.isAccessible) return defaultStoreAccentForeground;
  const accent = parseHexRgb(contrast.hex)!;
  const ink = parseHexRgb(contrast.foreground)!;
  const accentLuminance = toRelativeLuminance(accent);
  for (let percent = minInkPercent; percent < 100; percent++) {
    const color = rgbToHex(mixRgb(accent, ink, percent / 100));
    if (
      contrastBetween(getHexLuminance(color), accentLuminance) >=
      minAccentContrast
    ) {
      return color;
    }
  }
  return contrast.foreground;
}

export interface AccentEdges {
  onLight: number | null;
  onDark: number | null;
}

export function getAccentEdges(accentColor: string): AccentEdges | null {
  const light = resolveAccentContrast(accentColor, "light");
  const dark = resolveAccentContrast(accentColor, "dark");
  if (!light || !dark) return null;
  const onLight = contrastBetween(
    getHexLuminance(light.hex),
    lightInkLuminance,
  );
  const onDark = contrastBetween(
    getHexLuminance(dark.hex),
    darkGroundLuminance,
  );
  return {
    onLight:
      onLight < minAccentEdgeContrast ? Math.floor(onLight * 10) / 10 : null,
    onDark:
      onDark < minAccentEdgeContrast ? Math.floor(onDark * 10) / 10 : null,
  };
}

export function describeAccent(contrast: AccentContrast) {
  const edges = getAccentEdges(contrast.hex);
  const preset = findAccentPreset(contrast.hex);
  const text = preset
    ? `Easy to read in both themes. Dark pages use ${preset.dark.hex}.`
    : `${contrast.tone === "dark" ? "Black" : "White"} text is easy to read on it.`;
  const pages = [
    edges?.onLight ? "light" : null,
    edges?.onDark ? "dark" : null,
  ].filter(Boolean);
  if (pages.length === 0) return text;
  return `${text} On ${pages.join(" and ")} pages, buttons get a thin outline so they stand out.`;
}

export function getStoreBrandInitial(store: { name: string; slug: string }) {
  const source = store.name.trim() || store.slug;
  return (Array.from(source)[0] ?? "S").toLocaleUpperCase();
}

export function cleanLocalizedTextMap(
  entries: Record<string, string>,
  allowedLocales: readonly string[],
  maxLength: number,
): Record<string, string> | null {
  const cleaned: Record<string, string> = {};
  for (const locale of allowedLocales) {
    const value = entries[locale]?.trim();
    if (value) cleaned[locale] = value.slice(0, maxLength);
  }
  return Object.keys(cleaned).length > 0 ? cleaned : null;
}
