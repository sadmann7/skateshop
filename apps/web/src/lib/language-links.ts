import type { Locale } from "./locales.ts";

export interface LanguageLink {
  locale: Locale;
  href: string;
}

export function getLanguageLinks(
  locales: readonly Locale[],
  alternates: Partial<Record<Locale, string>>,
): LanguageLink[] {
  const links = locales.flatMap((locale) => {
    const href = alternates[locale];
    return href ? [{ locale, href }] : [];
  });
  return links.length > 1 ? links : [];
}

export function withSearch(href: string, search: string) {
  const query = search.startsWith("?") ? search.slice(1) : search;
  if (!query) return href;
  return `${href}${href.includes("?") ? "&" : "?"}${query}`;
}
