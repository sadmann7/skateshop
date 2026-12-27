const toneSteps = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];

// shadcn/ui's base colors, from https://ui.shadcn.com/r/colors/<name>.json.
const baseColorTones = {
  neutral:
    "#FAFAFA #F5F5F5 #E5E5E5 #D4D4D4 #A1A1A1 #737373 #525252 #404040 #262626 #171717 #0A0A0A",
  mauve:
    "#FAFAFA #F3F1F3 #E7E4E7 #D7D0D7 #A89EA9 #79697B #594C5B #463947 #2A212C #1D161E #0C090C",
  olive:
    "#FBFBF9 #F4F4F0 #E8E8E3 #D8D8D0 #ABAB9C #7C7C67 #5B5B4B #474739 #2B2B22 #1D1D16 #0C0C09",
  mist: "#F9FBFB #F1F3F3 #E3E7E8 #D0D6D8 #9CA8AB #67787C #4B585B #394447 #22292B #161B1D #090B0C",
  taupe:
    "#FBFAF9 #F3F1F1 #E8E4E3 #D8D2D0 #ABA09C #7C6D67 #5B4F4B #473C39 #2B2422 #1D1816 #0C0A09",
};

export type StoreBaseColor = keyof typeof baseColorTones;

export const storeBaseColors = Object.keys(baseColorTones) as StoreBaseColor[];

export function isStoreBaseColor(value: unknown): value is StoreBaseColor {
  return storeBaseColors.includes(value as StoreBaseColor);
}

export function getBaseColorTones(baseColor: StoreBaseColor | null) {
  const tones = baseColor ? baseColorTones[baseColor].split(" ") : [];
  return Object.fromEntries(
    toneSteps.map((step, index) => [
      `--tone-${step}`,
      tones[index] ?? "initial",
    ]),
  );
}

export function getBaseColorHex(baseColor: StoreBaseColor) {
  return getBaseColorTones(baseColor)["--tone-900"]!;
}

export function getStoreBaseColor(accentColor: string | null | undefined) {
  return (
    storeBaseColors.find(
      (baseColor) => getBaseColorHex(baseColor) === accentColor,
    ) ?? null
  );
}

export const baseSwatchClassName =
  "rounded-full border border-black/45 bg-linear-135 from-(--tone-900) from-50% to-(--tone-600) to-50% dark:border-white/40 forced-color-adjust-none forced-colors:border-[CanvasText] dark:forced-colors:border-[CanvasText] dark:from-(--tone-200) dark:to-(--tone-400)";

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
const headerHoverMix = 0.08;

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
  const baseColor = getStoreBaseColor(accentColor);
  const tones = getBaseColorTones(baseColor);
  const contrast =
    accentColor && !baseColor ? resolveAccentContrast(accentColor) : null;
  if (!contrast?.isAccessible) {
    return {
      ...tones,
      "--store-accent": defaultStoreAccent,
      "--store-accent-foreground": defaultStoreAccentForeground,
      "--store-accent-edge-light": noAccentEdge,
      "--store-accent-edge-dark": noAccentEdge,
      "--store-cover-body": `color-mix(in srgb, ${defaultStoreAccentForeground} ${coverBodyInkPercent}%, ${defaultStoreAccent})`,
      "--store-header-hover": `color-mix(in srgb, ${defaultStoreAccentForeground} ${headerHoverMix * 100}%, ${defaultStoreAccent})`,
      "--store-header-muted": `color-mix(in srgb, ${defaultStoreAccentForeground} ${headerMutedInkPercent}%, ${defaultStoreAccent})`,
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

  return {
    ...tones,
    "--store-accent": contrast.hex,
    "--store-accent-foreground": contrast.foreground,
    "--store-accent-edge-light": lightEdge,
    "--store-accent-edge-dark": darkEdge,
    "--store-cover-body": getFadedAccentInk(contrast.hex, coverBodyInkPercent),
    "--store-header-hover": getHeaderHover(contrast),
    "--store-header-muted": getFadedAccentInk(
      contrast.hex,
      headerMutedInkPercent,
    ),
  } as Record<string, string>;
}

function getHeaderHover({ hex, foreground, tone }: AccentContrast) {
  const accent = parseHexRgb(hex)!;
  const ink = parseHexRgb(foreground)!;
  const towardInk = rgbToHex(mixRgb(accent, ink, headerHoverMix));
  const ratio = contrastBetween(
    toRelativeLuminance(parseHexRgb(towardInk)!),
    toRelativeLuminance(ink),
  );
  if (ratio >= minAccentContrast) return towardInk;
  const awayFromInk: [number, number, number] =
    tone === "dark" ? [255, 255, 255] : [0, 0, 0];
  return rgbToHex(mixRgb(accent, awayFromInk, headerHoverMix));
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
