export interface AccentPreset {
  hex: string;
  label: string;
}

export const storeAccentPresets: readonly AccentPreset[] = [
  { hex: "#FFC800", label: "Yellow" },
  { hex: "#1D4ED8", label: "Blue" },
  { hex: "#DC4A3D", label: "Red" },
  { hex: "#15803D", label: "Green" },
  { hex: "#18181B", label: "Black" },
];

export const defaultStoreAccent = "var(--primary)";
export const defaultStoreAccentForeground = "var(--primary-foreground)";

export const storeLogoTypes = ["image/png", "image/jpeg"] as const;

export const storeCoverTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
] as const;

export const maxStoreLogoBytes = 2 * 1024 * 1024;
export const maxStoreCoverBytes = 4 * 1024 * 1024;
export const maxCoverHeadlineLength = 80;
export const maxCoverTaglineLength = 160;
export const minAccentContrast = 4.5;
export const minAccentEdgeContrast = 3;

const darkInk = "#0A0A0A";
const lightInk = "#FFFFFF";
const lightAccentEdge = "inset 0 0 0 1px rgb(0 0 0 / 12%)";
const darkAccentEdge = "inset 0 0 0 1px rgb(255 255 255 / 14%)";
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
  foreground: "#0A0A0A" | "#FFFFFF";
  tone: "dark" | "light";
  ratio: number;
  isAccessible: boolean;
  suggestion: string | null;
}

function rgbToHex([r, g, b]: [number, number, number]) {
  return `#${toHexChannel(r)}${toHexChannel(g)}${toHexChannel(b)}`;
}

function scaleRgb(
  [r, g, b]: [number, number, number],
  target: number,
  amount: number,
): [number, number, number] {
  return [
    r + (target - r) * amount,
    g + (target - g) * amount,
    b + (target - b) * amount,
  ];
}

function findAccessibleSuggestion(rgb: [number, number, number]): string {
  for (let step = 1; step <= 40; step++) {
    const amount = step * 0.025;
    const darker = scaleRgb(rgb, 0, amount);
    if (
      contrastBetween(toRelativeLuminance(darker), lightInkLuminance) >=
      minAccentContrast
    ) {
      return rgbToHex(darker);
    }
    const lighter = scaleRgb(rgb, 255, amount);
    if (
      contrastBetween(toRelativeLuminance(lighter), darkInkLuminance) >=
      minAccentContrast
    ) {
      return rgbToHex(lighter);
    }
  }
  return darkInk;
}

export function resolveAccentContrast(value: string): AccentContrast | null {
  const hex = normalizeHexColor(value);
  if (!hex) return null;
  const rgb = parseHexRgb(hex);
  if (!rgb) return null;

  const luminance = toRelativeLuminance(rgb);
  const darkRatio = contrastBetween(luminance, darkInkLuminance);
  const lightRatio = contrastBetween(luminance, lightInkLuminance);
  const usesDarkInk = darkRatio >= lightRatio;
  const ratio = usesDarkInk ? darkRatio : lightRatio;
  const isAccessible = ratio >= minAccentContrast;

  return {
    hex,
    foreground: usesDarkInk ? darkInk : lightInk,
    tone: usesDarkInk ? "dark" : "light",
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

export function getStoreThemeStyle(accentColor: string | null | undefined) {
  const contrast = accentColor ? resolveAccentContrast(accentColor) : null;
  if (!contrast?.isAccessible) {
    return {
      "--store-accent": defaultStoreAccent,
      "--store-accent-foreground": defaultStoreAccentForeground,
    } as Record<string, string>;
  }
  const rgb = parseHexRgb(contrast.hex);
  const luminance = rgb ? toRelativeLuminance(rgb) : darkInkLuminance;
  const lightEdge =
    contrastBetween(luminance, lightInkLuminance) < minAccentEdgeContrast
      ? lightAccentEdge
      : "none";
  const darkEdge =
    contrastBetween(luminance, darkGroundLuminance) < minAccentEdgeContrast
      ? darkAccentEdge
      : "none";

  return {
    "--store-accent": contrast.hex,
    "--store-accent-foreground": contrast.foreground,
    "--store-accent-edge-light": lightEdge,
    "--store-accent-edge-dark": darkEdge,
  } as Record<string, string>;
}

export interface AccentEdges {
  onLight: number | null;
  onDark: number | null;
}

export function getAccentEdges(hex: string): AccentEdges | null {
  const rgb = parseHexRgb(hex);
  if (!rgb) return null;
  const luminance = toRelativeLuminance(rgb);
  const onLight = contrastBetween(luminance, lightInkLuminance);
  const onDark = contrastBetween(luminance, darkGroundLuminance);
  return {
    onLight:
      onLight < minAccentEdgeContrast ? Math.floor(onLight * 10) / 10 : null,
    onDark:
      onDark < minAccentEdgeContrast ? Math.floor(onDark * 10) / 10 : null,
  };
}

export function describeAccent(contrast: AccentContrast) {
  const edges = getAccentEdges(contrast.hex);
  const text = `${contrast.tone === "dark" ? "Black" : "White"} text is easy to read on it.`;
  const pages = [
    edges?.onLight ? "white" : null,
    edges?.onDark ? "dark" : null,
  ].filter(Boolean);
  if (pages.length === 0) return text;
  return `${text} On ${pages.join(" and ")} pages, buttons get a thin outline so they stand out.`;
}

export function getStoreCoverText(
  store: {
    name: string;
    description: string | null;
    defaultLocale: string;
    coverHeadline?: Record<string, string> | null;
    coverTagline?: Record<string, string> | null;
  },
  locale: string,
) {
  const headline =
    store.coverHeadline?.[locale]?.trim() ||
    store.coverHeadline?.[store.defaultLocale]?.trim() ||
    store.name;
  const tagline =
    store.coverTagline?.[locale]?.trim() ||
    store.coverTagline?.[store.defaultLocale]?.trim() ||
    store.description?.trim() ||
    null;

  return { headline, tagline };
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
