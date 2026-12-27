export const locales = ["en", "es", "de", "ar"] as const;

export type Locale = (typeof locales)[number];

export const localeNativeNames: Record<Locale, string> = {
  en: "English",
  es: "Español",
  de: "Deutsch",
  ar: "العربية",
};

const rtlLocales = new Set<string>(["ar"]);

export function isLocale(value: string): value is Locale {
  return (locales as readonly string[]).includes(value);
}

export function getDirection(locale: Locale) {
  return rtlLocales.has(locale) ? "rtl" : "ltr";
}

export function getNameDirection(name: string) {
  const letterCount = name.match(/\p{L}/gu)?.length ?? 0;
  const rtlLetterCount =
    name.match(/[\p{Script=Arabic}\p{Script=Hebrew}]/gu)?.length ?? 0;
  return rtlLetterCount > 0 && rtlLetterCount * 2 >= letterCount
    ? "rtl"
    : "ltr";
}

export function getTextLanguage(textLocale: string, pageLocale: string) {
  if (textLocale === pageLocale || !isLocale(textLocale)) return {};
  return { lang: textLocale, dir: getDirection(textLocale) };
}

const languageNames = new Intl.DisplayNames(["en"], { type: "language" });

export function getStoreLanguages(store: {
  defaultLocale: string;
  locales: string[];
}) {
  return [
    store.defaultLocale,
    ...store.locales.filter((locale) => locale !== store.defaultLocale),
  ]
    .filter(isLocale)
    .map((locale) => ({
      locale,
      label: languageNames.of(locale) ?? locale,
      direction: getDirection(locale),
    }));
}

export type StoreLanguage = ReturnType<typeof getStoreLanguages>[number];
