import type { Locale } from "./locales.ts";

export function getAlternates(
  hrefs: Partial<Record<Locale, string>>,
  locale: Locale,
  defaultLocale: string,
) {
  const canonical = hrefs[locale];
  if (Object.keys(hrefs).length < 2) return { canonical };

  const languages: Record<string, string> = { ...hrefs };
  const defaultHref = hrefs[defaultLocale as Locale];
  if (defaultHref) languages["x-default"] = defaultHref;

  return { canonical, languages };
}

export function getSitemapLanguages(
  hrefs: Partial<Record<Locale, string>>,
  defaultLocale: string,
): Record<string, string> | undefined {
  if (Object.keys(hrefs).length < 2) return undefined;
  const languages: Record<string, string> = {};
  for (const [locale, href] of Object.entries(hrefs)) {
    if (href) languages[locale] = href;
  }
  const defaultHref = hrefs[defaultLocale as Locale];
  if (defaultHref) languages["x-default"] = defaultHref;
  return languages;
}
