import type { Store } from "@skateshop/db/schema";

export type StoreStyle = Store["style"];
export type StoreColorMode = Store["colorMode"];
export type StoreBaseColor = NonNullable<Store["baseColor"]>;
export type StoreAccentStrength = NonNullable<Store["accentStrength"]>;
export type StoreHeadingFont = NonNullable<Store["headingFont"]>;
export type StoreBodyFont = NonNullable<Store["bodyFont"]>;

export const storeStyles = [
  "plain",
  "workshop",
  "zine",
  "soft",
] as const satisfies readonly StoreStyle[];

export const storeColorModes = [
  "system",
  "light",
  "dark",
] as const satisfies readonly StoreColorMode[];

export const storeBaseColors = [
  "neutral",
  "stone",
  "zinc",
  "mauve",
  "olive",
  "mist",
  "taupe",
] as const satisfies readonly StoreBaseColor[];

export const storeAccentStrengths = [
  "subtle",
  "standard",
  "bold",
  "tint",
] as const satisfies readonly StoreAccentStrength[];

export const storeHeadingFonts = [
  "geist",
  "instrument_serif",
  "geist_mono",
  "archivo",
] as const satisfies readonly StoreHeadingFont[];

export const storeBodyFonts = [
  "geist",
  "newsreader",
  "geist_mono",
] as const satisfies readonly StoreBodyFont[];

export interface StoreStyleDefaults {
  accentStrength: StoreAccentStrength;
  headingFont: StoreHeadingFont;
  bodyFont: StoreBodyFont;
}

export const storeStyleDefaults: Record<StoreStyle, StoreStyleDefaults> = {
  plain: {
    accentStrength: "standard",
    headingFont: "geist",
    bodyFont: "geist",
  },
  workshop: {
    accentStrength: "bold",
    headingFont: "archivo",
    bodyFont: "geist",
  },
  zine: {
    accentStrength: "subtle",
    headingFont: "instrument_serif",
    bodyFont: "geist",
  },
  soft: { accentStrength: "tint", headingFont: "geist", bodyFont: "geist" },
};

export interface StoreStyleSettings {
  style: StoreStyle;
  colorMode: StoreColorMode;
  accentStrength: StoreAccentStrength | null;
  headingFont: StoreHeadingFont | null;
  bodyFont: StoreBodyFont | null;
}

export interface ResolvedStoreStyle extends StoreStyleDefaults {
  style: StoreStyle;
  colorMode: StoreColorMode;
}

export function resolveStoreStyle(
  settings: StoreStyleSettings,
): ResolvedStoreStyle {
  const defaults = storeStyleDefaults[settings.style];
  return {
    style: settings.style,
    colorMode: settings.colorMode,
    accentStrength: settings.accentStrength ?? defaults.accentStrength,
    headingFont: settings.headingFont ?? defaults.headingFont,
    bodyFont: settings.bodyFont ?? defaults.bodyFont,
  };
}

export const storeStyleOverrideKeys = [
  "accentStrength",
  "headingFont",
  "bodyFont",
] as const satisfies readonly (keyof StoreStyleDefaults)[];

export type StoreStyleOverrideKey = (typeof storeStyleOverrideKeys)[number];

export function followsStoreStyle(
  settings: StoreStyleSettings,
  key: StoreStyleOverrideKey,
) {
  const value = settings[key];
  return value === null || value === storeStyleDefaults[settings.style][key];
}

export function normalizeStoreStyle<Settings extends StoreStyleSettings>(
  settings: Settings,
): Settings {
  return {
    ...settings,
    accentStrength: followsStoreStyle(settings, "accentStrength")
      ? null
      : settings.accentStrength,
    headingFont: followsStoreStyle(settings, "headingFont")
      ? null
      : settings.headingFont,
    bodyFont: followsStoreStyle(settings, "bodyFont")
      ? null
      : settings.bodyFont,
  };
}

export function isStoreStyle(value: unknown): value is StoreStyle {
  return storeStyles.includes(value as StoreStyle);
}

export function isStoreColorMode(value: unknown): value is StoreColorMode {
  return storeColorModes.includes(value as StoreColorMode);
}

export function isStoreBaseColor(value: unknown): value is StoreBaseColor {
  return storeBaseColors.includes(value as StoreBaseColor);
}

export function isStoreAccentStrength(
  value: unknown,
): value is StoreAccentStrength {
  return storeAccentStrengths.includes(value as StoreAccentStrength);
}

export function isStoreHeadingFont(value: unknown): value is StoreHeadingFont {
  return storeHeadingFonts.includes(value as StoreHeadingFont);
}

export function isStoreBodyFont(value: unknown): value is StoreBodyFont {
  return storeBodyFonts.includes(value as StoreBodyFont);
}

export function getStoreStyleAttributes(
  resolved: ResolvedStoreStyle,
  hasAccent: boolean,
) {
  return {
    "data-style": resolved.style,
    "data-heading-font": resolved.headingFont,
    "data-body-font": resolved.bodyFont,
    "data-accent": hasAccent ? resolved.accentStrength : "none",
  };
}

export function getStoreForcedTheme(colorMode: StoreColorMode) {
  return colorMode === "system" ? undefined : colorMode;
}
