import {
  getProductStock,
  getStoreBySlug,
  getStoreProduct,
  listSoldOutProductIds,
  listStoreProducts,
  type StorefrontStore,
} from "@skateshop/db/storefront";
import { cacheLife, cacheTag } from "next/cache";
import { connection } from "next/server";
import { cache } from "react";

import { getDb } from "@/lib/db";
import { isLocale, type Locale } from "@/lib/locales";
import { defaultLocaleSegment, getStoreBaseUrl } from "@/lib/tenancy";

export interface Storefront {
  store: StorefrontStore;
  locale: Locale;
  locales: Locale[];
  isDefaultLocalePrefixed: boolean;
  href: (path?: string, locale?: Locale) => string;
}

export const placeholderStoreSlug = "_placeholder";

export function getStoreTag(storeId: string) {
  return `store:${storeId}`;
}

export function getStoreSlugTag(slug: string) {
  return `store-slug:${slug}`;
}

async function loadStore(slug: string) {
  "use cache";
  cacheLife("days");
  cacheTag(getStoreSlugTag(slug));

  const store = await getStoreBySlug(getDb(), slug);
  if (store) cacheTag(getStoreTag(store.id));
  return store ?? null;
}

export const getStorefront = cache(
  async (slug: string, localeSegment: string): Promise<Storefront | null> => {
    if (slug === placeholderStoreSlug) return null;

    const store = await loadStore(slug);
    if (!store) return null;

    const locale =
      localeSegment === defaultLocaleSegment
        ? store.defaultLocale
        : localeSegment;
    const locales = store.locales.filter(isLocale);
    if (!isLocale(locale) || !locales.includes(locale)) return null;

    const baseUrl = getStoreBaseUrl(slug);
    const { defaultLocale } = store;

    return {
      store,
      locale,
      locales,
      isDefaultLocalePrefixed: localeSegment === store.defaultLocale,
      href: (path = "", hrefLocale = locale) => {
        const prefix = hrefLocale === defaultLocale ? "" : `/${hrefLocale}`;
        return `${baseUrl}${prefix}${path}` || "/";
      },
    };
  },
);

export async function getStoreProducts(store: StorefrontStore, locale: Locale) {
  "use cache";
  cacheLife("days");
  cacheTag(getStoreTag(store.id));

  const products = await listStoreProducts(getDb(), store, locale);
  return products.map(({ id, name, slug, price, image }) => ({
    id,
    name,
    slug,
    price,
    image,
  }));
}

export async function getStoreProductBySlug(
  store: StorefrontStore,
  locale: Locale,
  slug: string,
) {
  "use cache";
  cacheLife("days");
  cacheTag(getStoreTag(store.id));

  const product = await getStoreProduct(getDb(), store, locale, slug);
  if (!product) return null;
  return {
    ...product,
    variants: product.variants.map(({ id, name, price }) => ({
      id,
      name,
      price,
    })),
  };
}

export const getSoldOutProductIds = cache(async (storeId: string) => {
  await connection();
  return new Set(await listSoldOutProductIds(getDb(), storeId));
});

export async function getLiveProductStock(storeId: string, productId: string) {
  await connection();
  return getProductStock(getDb(), storeId, productId);
}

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
