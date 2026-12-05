import { getStoreBySlug, type StorefrontStore } from "@skateshop/db/storefront";
import { headers } from "next/headers";
import { cache } from "react";

import { getDb } from "@/lib/db";
import { isLocale, type Locale } from "@/lib/locales";
import {
  defaultLocaleSegment,
  getDeploymentHostnames,
  getRootDomain,
  getStoreSlugFromHost,
} from "@/lib/tenancy";

export interface Storefront {
  store: StorefrontStore;
  locale: Locale;
  locales: Locale[];
  isDefaultLocalePrefixed: boolean;
  href: (path?: string, locale?: Locale) => string;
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
    const basePath =
      getStoreSlugFromHost(host, getRootDomain(), getDeploymentHostnames()) ===
      slug
        ? ""
        : `/s/${slug}`;

    return {
      store,
      locale,
      locales,
      isDefaultLocalePrefixed: localeSegment === store.defaultLocale,
      href(path = "", hrefLocale = locale) {
        const prefix =
          hrefLocale === store.defaultLocale ? "" : `/${hrefLocale}`;
        return `${basePath}${prefix}${path}` || "/";
      },
    };
  },
);

export function productPath(slug: string) {
  return `/${encodeURIComponent(slug)}`;
}
