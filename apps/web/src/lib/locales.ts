export const locales = ["en", "es", "de", "ar"] as const;

export type Locale = (typeof locales)[number];

const rtlLocales = new Set<string>(["ar"]);

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}

export function getDirection(locale: Locale) {
  return rtlLocales.has(locale) ? "rtl" : "ltr";
}
