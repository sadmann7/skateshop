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
