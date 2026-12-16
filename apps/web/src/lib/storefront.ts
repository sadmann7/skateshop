import { getCheckoutStore } from "@skateshop/db/checkout";
import { getCartDiscountCode } from "@skateshop/db/discounts";
import { getCartGiftCard } from "@skateshop/db/gift-cards";
import { storePolicyKinds } from "@skateshop/db/policies";
import {
  getNextPostPublishAt,
  getStorefrontPost,
  listStorefrontPosts,
  normalizePostTags,
} from "@skateshop/db/posts";
import { listProductReviews } from "@skateshop/db/reviews";
import { listStorefrontHomeSections } from "@skateshop/db/sections";
import { listShippingRates } from "@skateshop/db/shipping";
import {
  getProductStock,
  getStoreBySlug,
  getStoreCanAcceptPayments,
  getStoreCollection,
  getStoreHasCartReminders,
  getStoreNavigation,
  getStorePage,
  getStoreProduct,
  listProductStock,
  listStoreCollections,
  listStorePolicyPages,
  listStoreProducts,
  listStoreProductsByIds,
  listStoreSitemapEntries,
  searchStoreProducts,
  type StorefrontStore,
} from "@skateshop/db/storefront";
import { cacheLife, cacheTag } from "next/cache";
import { connection } from "next/server";
import { cache } from "react";

import type { Translator } from "@/lib/i18n";

import { cacheTags } from "@/lib/cache-tags";
import { getDb } from "@/lib/db";
import { isLocale, type Locale } from "@/lib/locales";
import {
  applyStoreDomain,
  defaultLocaleSegment,
  parseStoreSegment,
} from "@/lib/tenancy";

export interface Storefront {
  store: StorefrontStore;
  locale: Locale;
  locales: Locale[];
  isDefaultLocalePrefixed: boolean;
  href: (path?: string, locale?: Locale) => string;
  canonicalHref: (path?: string, locale?: Locale) => string;
  origin: string | undefined;
}

export const placeholderStoreSlug = "_placeholder";

export async function loadStore(slug: string) {
  "use cache";
  cacheLife("days");
  cacheTag(cacheTags.storeSlug(slug));

  const store = await getStoreBySlug(await getDb(), slug);
  if (store) cacheTag(cacheTags.store(store.id));
  return store ?? null;
}

export const getStorefront = cache(
  async (
    segment: string,
    localeSegment: string,
  ): Promise<Storefront | null> => {
    const segmentLinks = parseStoreSegment(segment);
    if (!segmentLinks || segmentLinks.slug === placeholderStoreSlug) {
      return null;
    }

    const store = await loadStore(segmentLinks.slug);
    if (!store) return null;
    const links = applyStoreDomain(segmentLinks, store.domain);
    if (!links) return null;

    const locale =
      localeSegment === defaultLocaleSegment
        ? store.defaultLocale
        : localeSegment;
    const locales = store.locales.filter(isLocale);
    if (!isLocale(locale) || !locales.includes(locale)) return null;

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
        withLocale(links.basePath, path, hrefLocale),
      canonicalHref: (path = "", hrefLocale = locale) =>
        withLocale(links.canonicalBase, path, hrefLocale),
      origin: links.origin,
    };
  },
);

type ProductTile = Awaited<ReturnType<typeof listStoreProducts>>[number];

function toCatalogProduct({
  id,
  name,
  locale,
  slug,
  price,
  hasMultiplePrices,
  singleVariantId,
  image,
  rating,
  createdAt,
}: ProductTile) {
  return {
    id,
    name,
    locale,
    slug,
    price,
    hasMultiplePrices,
    singleVariantId,
    image,
    rating,
    createdAt: createdAt.getTime(),
  };
}

export type CatalogProduct = ReturnType<typeof toCatalogProduct>;

export async function getStoreProducts(store: StorefrontStore, locale: Locale) {
  "use cache";
  cacheLife("days");
  cacheTag(cacheTags.store(store.id));

  const products = await listStoreProducts(await getDb(), store, locale);
  return products.map(toCatalogProduct);
}

export async function getStoreHomeSections(
  store: StorefrontStore,
  locale: Locale,
) {
  "use cache";
  cacheLife("days");
  cacheTag(cacheTags.store(store.id));

  return listStorefrontHomeSections(await getDb(), store, locale);
}

export async function getStoreFeaturedProducts(
  store: StorefrontStore,
  locale: Locale,
  productIds: string[],
) {
  "use cache";
  cacheLife("days");
  cacheTag(cacheTags.store(store.id));

  const products = await listStoreProductsByIds(
    await getDb(),
    store,
    locale,
    productIds,
  );
  return products.map(toCatalogProduct);
}

export async function getStoreCollections(
  store: StorefrontStore,
  locale: Locale,
) {
  "use cache";
  cacheLife("days");
  cacheTag(cacheTags.store(store.id));

  return listStoreCollections(await getDb(), store, locale);
}

export async function getStoreCollectionBySlug(
  store: StorefrontStore,
  locale: Locale,
  slug: string,
) {
  "use cache";
  cacheLife("days");
  cacheTag(cacheTags.store(store.id));

  const collection = await getStoreCollection(
    await getDb(),
    store,
    locale,
    slug,
  );
  if (!collection) return null;
  return { ...collection, products: collection.products.map(toCatalogProduct) };
}

export const maxSearchLength = 100;

export function normalizeSearch(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value[0] : value;
  return (raw ?? "").replace(/\s+/g, " ").trim().slice(0, maxSearchLength);
}

export async function searchStore(
  store: StorefrontStore,
  locale: Locale,
  query: string,
  limit?: number,
) {
  "use cache";
  cacheLife("hours");
  cacheTag(cacheTags.store(store.id));

  const products = await searchStoreProducts(
    await getDb(),
    store,
    locale,
    query,
    { limit },
  );
  return products.map(toCatalogProduct);
}

export async function getStoreProductBySlug(
  store: StorefrontStore,
  locale: Locale,
  slug: string,
) {
  "use cache";
  cacheLife("days");
  cacheTag(cacheTags.store(store.id));

  const product = await getStoreProduct(await getDb(), store, locale, slug);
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

export async function getStoreProductReviews(
  store: StorefrontStore,
  productId: string,
) {
  "use cache";
  cacheLife("days");
  cacheTag(cacheTags.store(store.id));

  return listProductReviews(await getDb(), store.id, productId);
}

export const getLiveProductStocks = cache(async (storeId: string) => {
  await connection();
  const rows = await listProductStock(await getDb(), storeId);
  return new Map(rows.map((row) => [row.id, row.stock]));
});

export const getLiveCanAcceptPayments = cache(async (storeId: string) => {
  await connection();
  return getStoreCanAcceptPayments(await getDb(), storeId);
});

export const getLiveHasCartReminders = cache(async (storeId: string) => {
  await connection();
  return getStoreHasCartReminders(await getDb(), storeId);
});

export const getLiveCartCodes = cache(async (storeId: string) => {
  await connection();
  const store = await getCheckoutStore(await getDb(), storeId);
  return {
    hasDiscountCodes: store?.hasDiscountCodes ?? false,
    hasGiftCardCodes: store?.hasGiftCardCodes ?? false,
  };
});

export const getLiveCartDiscountCode = cache(
  async (storeId: string, id: string) => {
    await connection();
    return getCartDiscountCode(await getDb(), storeId, id);
  },
);

export const getLiveCartGiftCard = cache(
  async (storeId: string, id: string, pendingOrderId: string | null) => {
    await connection();
    return getCartGiftCard(await getDb(), storeId, id, pendingOrderId);
  },
);

export const getLiveProductStock = cache(
  async (storeId: string, productId: string) => {
    await connection();
    return getProductStock(await getDb(), storeId, productId);
  },
);

export const getLiveShippingRates = cache(
  async (storeId: string, locale: Locale) => {
    await connection();
    return listShippingRates(await getDb(), storeId, locale);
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

export function collectionPath(slug: string) {
  return `/collections/${encodeURIComponent(slug)}`;
}

export function pagePath(slug: string) {
  return `/pages/${encodeURIComponent(slug)}`;
}

export const searchPath = "/search";

export const blogPath = "/blog";
export const giftCardsPath = "/gift-cards";

export const blogFeedPath = `${blogPath}/rss.xml`;

export function postPath(slug: string) {
  return `${blogPath}/${encodeURIComponent(slug)}`;
}

export const postsPerPage = 12;

export function getBlogFeedTypes(
  storefront: Pick<Storefront, "canonicalHref" | "store">,
  t: Translator,
) {
  return {
    "application/rss+xml": [
      {
        url: storefront.canonicalHref(blogFeedPath),
        title: t("store.blogFeed", { store: storefront.store.name }),
      },
    ],
  };
}

export function normalizeBlogTag(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw ? (normalizePostTags([raw])[0] ?? "") : "";
}

export function normalizeBlogPage(value: string | string[] | undefined) {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw || !/^[1-9]\d{0,5}$/.test(raw)) return 1;
  return Number(raw);
}

export function getBlogHref(
  storefront: Pick<Storefront, "href">,
  { tag, page }: { tag?: string; page?: number },
) {
  const query = new URLSearchParams();
  if (tag) query.set("tag", tag);
  if (page && page > 1) query.set("page", String(page));
  const search = query.toString();
  return `${storefront.href(blogPath)}${search ? `?${search}` : ""}`;
}

// A scheduled post has to show up on time, so a cache that could show it
// expires before it goes live. One ending within five minutes renders on request.
function cacheUntilNextPost(nextPublishAt: Date | null, now: Date) {
  if (!nextPublishAt) {
    cacheLife("days");
    return;
  }
  const seconds = Math.ceil((nextPublishAt.getTime() - now.getTime()) / 1000);
  if (seconds >= 86_400) {
    cacheLife("hours");
    return;
  }
  const revalidate = Math.max(seconds, 1);
  cacheLife({ revalidate, expire: revalidate + 1 });
}

export async function getStorePosts(store: StorefrontStore, locale: Locale) {
  "use cache";
  cacheTag(cacheTags.store(store.id));

  const db = await getDb();
  const now = new Date();
  const [posts, nextPublishAt] = await Promise.all([
    listStorefrontPosts(db, store, locale, now),
    getNextPostPublishAt(db, store.id, now),
  ]);
  cacheUntilNextPost(nextPublishAt, now);
  return posts;
}

export type StorefrontPost = Awaited<ReturnType<typeof getStorePosts>>[number];

export async function getStorePostBySlug(
  store: StorefrontStore,
  locale: Locale,
  slug: string,
) {
  "use cache";
  cacheTag(cacheTags.store(store.id));

  const db = await getDb();
  const now = new Date();
  const [post, nextPublishAt] = await Promise.all([
    getStorefrontPost(db, store, locale, slug, now),
    getNextPostPublishAt(db, store.id, now, slug),
  ]);
  cacheUntilNextPost(nextPublishAt, now);
  return post ?? null;
}

export async function getStoreNavigationData(
  store: StorefrontStore,
  locale: Locale,
) {
  "use cache";
  cacheLife("days");
  cacheTag(cacheTags.store(store.id));

  const navigation = await getStoreNavigation(await getDb(), store, locale);
  return { ...navigation, year: new Date().getUTCFullYear() };
}

export async function getStorePageBySlug(
  store: StorefrontStore,
  locale: Locale,
  slug: string,
) {
  "use cache";
  cacheLife("days");
  cacheTag(cacheTags.store(store.id));

  return getStorePage(await getDb(), store, locale, slug);
}

export async function getStorePolicyPages(
  store: StorefrontStore,
  locale: Locale,
) {
  "use cache";
  cacheLife("days");
  cacheTag(cacheTags.store(store.id));

  return listStorePolicyPages(await getDb(), store, locale, [
    ...storePolicyKinds,
  ]);
}

export async function getStoreSitemapData(store: StorefrontStore) {
  "use cache";
  cacheLife("hours");
  cacheTag(cacheTags.store(store.id));

  return listStoreSitemapEntries(await getDb(), store);
}
