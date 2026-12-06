import { getStoreBySlug, type StorefrontStore } from "@skateshop/db/storefront";
import { headers } from "next/headers";
import { cache } from "react";

import { getDb } from "@/lib/db";
import { isLocale, type Locale } from "@/lib/locales";
import {
  defaultLocaleSegment,
  getRootDomain,
  getStoreSlugFromHost,
  getStoreUrl,
} from "@/lib/tenancy";

export interface Storefront {
  store: StorefrontStore;
  locale: Locale;
  locales: Locale[];
  isDefaultLocalePrefixed: boolean;
  href: (path?: string, locale?: Locale) => string;
  canonicalHref: (path?: string, locale?: Locale) => string;
}

export const getStorefront = cache(
  async (slug: string, localeSegment: string): Promise<Storefront | null> => {
    const store = await getStoreBySlug(getDb(), slug);
    if (!store) return null;

    const locale =
      localeSegment === defaultLocaleSegment
        ? store.defaultLocale
        : localeSegment;
    const locales = store.locales.filter(isLocale);
    if (!isLocale(locale) || !locales.includes(locale)) return null;

    const host = (await headers()).get("host") ?? "";
    const rootDomain = getRootDomain();
    const basePath =
      getStoreSlugFromHost(host, rootDomain) === slug ? "" : `/s/${slug}`;
    const storeUrl = getStoreUrl(slug, host, rootDomain);
    const canonicalBase =
      basePath && URL.canParse(storeUrl) ? storeUrl : basePath;

    const { defaultLocale } = store;

    function withLocale(base: string, path: string, hrefLocale: Locale) {
      const prefix = hrefLocale === defaultLocale ? "" : `/${hrefLocale}`;
      return `${base}${prefix}${path}` || "/";
    }

    return {
      store,
      locale,
      locales,
      isDefaultLocalePrefixed: localeSegment === store.defaultLocale,
      href: (path = "", hrefLocale = locale) =>
        withLocale(basePath, path, hrefLocale),
      canonicalHref: (path = "", hrefLocale = locale) =>
        withLocale(canonicalBase, path, hrefLocale),
    };
  },
);

export function mapLocalePaths(
  paths: Partial<Record<Locale, string>>,
  toHref: (path: string, locale: Locale) => string,
) {
  return Object.fromEntries(
    Object.entries(paths).map(([locale, path]) => [
      locale,
      toHref(path, locale as Locale),
    ]),
  ) as Partial<Record<Locale, string>>;
}

export function productPath(slug: string) {
  return `/${encodeURIComponent(slug)}`;
}
