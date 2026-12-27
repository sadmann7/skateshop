export interface AccentPreset {
  hex: string;
  label: string;
}

export const storeAccentPresets: readonly AccentPreset[] = [
  { hex: "#18181B", label: "Black" },
  { hex: "#FDC700", label: "Yellow" },
  { hex: "#1447E6", label: "Blue" },
  { hex: "#008236", label: "Green" },
  { hex: "#C10007", label: "Red" },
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
export const maxCoverTaglineLength = 160;
export const minAccentContrast = 4.5;
export const minAccentEdgeContrast = 3;
const coverBodyInkPercent = 88;
const headerMutedInkPercent = 76;
const headerHoverPercent = 8;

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
      "--store-cover-body": `color-mix(in srgb, ${defaultStoreAccentForeground} ${coverBodyInkPercent}%, ${defaultStoreAccent})`,
      "--store-header-muted": `color-mix(in srgb, ${defaultStoreAccentForeground} ${headerMutedInkPercent}%, ${defaultStoreAccent})`,
      "--store-header-hover": `color-mix(in srgb, ${defaultStoreAccentForeground} ${headerHoverPercent}%, ${defaultStoreAccent})`,
    } as Record<string, string>;
  }
  const rgb = parseHexRgb(contrast.hex);
  const luminance = rgb ? toRelativeLuminance(rgb) : darkInkLuminance;
  const lightEdge =
    contrastBetween(luminance, lightInkLuminance) < minAccentEdgeContrast
      ? lightAccentEdge
      : noAccentEdge;
  const darkEdge =
    contrastBetween(luminance, darkGroundLuminance) < minAccentEdgeContrast
      ? darkAccentEdge
      : noAccentEdge;
  const otherInk = contrast.foreground === darkInk ? lightInk : darkInk;
  const headerHover = [contrast.foreground, otherInk]
    .map((ink) =>
      rgbToHex(
        mixRgb(
          parseHexRgb(contrast.hex)!,
          parseHexRgb(ink)!,
          headerHoverPercent / 100,
        ),
      ),
    )
    .find(
      (hex) =>
        contrastBetween(
          toRelativeLuminance(parseHexRgb(hex)!),
          toRelativeLuminance(parseHexRgb(contrast.foreground)!),
        ) >= minAccentContrast,
    );

  return {
    "--store-accent": contrast.hex,
    "--store-accent-foreground": contrast.foreground,
    "--store-accent-edge-light": lightEdge,
    "--store-accent-edge-dark": darkEdge,
    "--store-cover-body": getFadedAccentInk(contrast.hex, coverBodyInkPercent),
    "--store-header-muted": getFadedAccentInk(
      contrast.hex,
      headerMutedInkPercent,
    ),
    "--store-header-hover": headerHover ?? contrast.hex,
  } as Record<string, string>;
}

export function getFadedAccentInk(accentColor: string, minInkPercent: number) {
  const contrast = resolveAccentContrast(accentColor);
  const accent = parseHexRgb(accentColor);
  const ink = contrast && parseHexRgb(contrast.foreground);
  if (!contrast?.isAccessible || !accent || !ink) {
    return defaultStoreAccentForeground;
  }
  const accentLuminance = toRelativeLuminance(accent);
  for (let percent = minInkPercent; percent < 100; percent++) {
    const color = rgbToHex(mixRgb(accent, ink, percent / 100));
    const luminance = toRelativeLuminance(parseHexRgb(color)!);
    if (contrastBetween(luminance, accentLuminance) >= minAccentContrast) {
      return color;
    }
  }
  return contrast.foreground;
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
