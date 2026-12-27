import { and, asc, eq, inArray, isNull, or, sql } from "drizzle-orm";

import type { Database } from "./index.ts";

import { storeVerifiedDomain } from "./domains.ts";
import {
  type SocialPlatform,
  socialPlatformMeta,
  socialPlatforms,
} from "./navigation.ts";
import { listProductRatings } from "./reviews.ts";
import {
  collections,
  collectionTranslations,
  productCollections,
  productImages,
  productOptions,
  productOptionTranslations,
  products,
  productTranslations,
  storeDomains,
  storeLinks,
  type StorePageKind,
  storePages,
  storePageTranslations,
  stores,
  variants,
  variantTranslations,
} from "./schema/index.ts";
import { searchConfig } from "./schema/search-config.ts";

const imageOrder = [asc(productImages.position), asc(productImages.createdAt)];
const imageColumns = {
  id: true,
  url: true,
  alt: true,
  width: true,
  height: true,
} as const;

/** Loads the public fields of an active store by its slug. */
export async function getStoreBySlug(db: Database, slug: string) {
  const store = await db.query.stores.findFirst({
    columns: {
      id: true,
      slug: true,
      name: true,
      description: true,
      defaultLocale: true,
      locales: true,
      currency: true,
      country: true,
      canAcceptPayments: true,
      isDemo: true,
      logo: true,
      accentColor: true,
      baseColor: true,
      style: true,
      colorMode: true,
      accentStrength: true,
      cartBehavior: true,
      lineQuantityLimit: true,
      hasGiftCards: true,
      giftCardAmounts: true,
      headingFont: true,
      bodyFont: true,
      coverImage: true,
      coverHeadline: true,
      coverTagline: true,
    },
    with: {
      domains: {
        columns: { hostname: true, verifiedAt: true },
        where: isNull(storeDomains.removedAt),
        limit: 1,
      },
    },
    where: and(eq(stores.slug, slug), isNull(stores.archivedAt)),
  });
  if (!store) return undefined;

  const { domains, ...rest } = store;
  const [domain] = domains;
  return {
    ...rest,
    domain: domain
      ? { hostname: domain.hostname, isVerified: domain.verifiedAt !== null }
      : null,
  };
}

/** Lists the name and description of the active stores with these slugs, in the order given. */
export async function listStoresBySlugs(db: Database, slugs: string[]) {
  if (slugs.length === 0) return [];

  const rows = await db
    .select({
      id: stores.id,
      slug: stores.slug,
      name: stores.name,
      description: stores.description,
    })
    .from(stores)
    .where(and(inArray(stores.slug, slugs), isNull(stores.archivedAt)));
  return rows.sort((a, b) => slugs.indexOf(a.slug) - slugs.indexOf(b.slug));
}

export type StorefrontStore = NonNullable<
  Awaited<ReturnType<typeof getStoreBySlug>>
>;

function pickTranslation<T extends { locale: string }>(
  translations: T[],
  locale: string,
  defaultLocale: string,
) {
  return (
    translations.find((translation) => translation.locale === locale) ??
    translations.find((translation) => translation.locale === defaultLocale) ??
    translations[0]
  );
}

/** Names a variant in a locale, falling back to its name in the store's default locale. */
export function pickVariantName(
  variant: { name: string; translations: { locale: string; name: string }[] },
  locale: string,
) {
  return (
    variant.translations.find((translation) => translation.locale === locale)
      ?.name ?? variant.name
  );
}

async function loadProductTiles(
  db: Database,
  store: StorefrontStore,
  locale: string,
  productIds?: string[],
) {
  if (productIds?.length === 0) return [];

  const rows = await db.query.products.findMany({
    columns: { id: true, createdAt: true },
    where: and(
      eq(products.storeId, store.id),
      eq(products.status, "active"),
      productIds ? inArray(products.id, productIds) : undefined,
    ),
    with: {
      translations: {
        columns: { locale: true, name: true, slug: true },
        orderBy: [asc(productTranslations.locale)],
      },
      variants: { columns: { id: true, price: true } },
      images: { columns: imageColumns, orderBy: imageOrder, limit: 1 },
    },
  });
  const ratings = await listProductRatings(
    db,
    store.id,
    rows.map((row) => row.id),
  );

  return rows.flatMap((row) => {
    const translation = pickTranslation(
      row.translations,
      locale,
      store.defaultLocale,
    );
    if (!translation || row.variants.length === 0) return [];

    const prices = row.variants.map((variant) => variant.price);
    return [
      {
        id: row.id,
        name: translation.name,
        locale: translation.locale,
        slug: translation.slug,
        price: Math.min(...prices),
        hasMultiplePrices: new Set(prices).size > 1,
        singleVariantId: row.variants.length === 1 ? row.variants[0]!.id : null,
        image: row.images[0] ?? null,
        rating: ratings.get(row.id) ?? null,
        createdAt: row.createdAt,
      },
    ];
  });
}

function inIdOrder<T extends { id: string }>(rows: T[], ids: string[]) {
  const byId = new Map(rows.map((row) => [row.id, row]));
  return ids.flatMap((id) => byId.get(id) ?? []);
}

/** Lists a store's active products in a locale, falling back to the store's default locale or any saved translation. */
export async function listStoreProducts(
  db: Database,
  store: StorefrontStore,
  locale: string,
) {
  const collator = new Intl.Collator(locale);
  const tiles = await loadProductTiles(db, store, locale);
  return tiles.sort((a, b) => collator.compare(a.name, b.name));
}

/** Lists a store's active products matching the given IDs, in that order. */
export async function listStoreProductsByIds(
  db: Database,
  store: StorefrontStore,
  locale: string,
  productIds: string[],
) {
  if (productIds.length === 0) return [];
  const tiles = await loadProductTiles(db, store, locale, productIds);
  return inIdOrder(tiles, productIds);
}

/** Lists a store's collections that hold an active product, in the store's order, named in a locale or the store's default locale. */
export async function listStoreCollections(
  db: Database,
  store: StorefrontStore,
  locale: string,
) {
  const filled = await db
    .selectDistinct({ id: productCollections.collectionId })
    .from(productCollections)
    .innerJoin(
      products,
      and(
        eq(products.id, productCollections.productId),
        eq(products.storeId, productCollections.storeId),
      ),
    )
    .innerJoin(
      variants,
      and(
        eq(variants.productId, products.id),
        eq(variants.storeId, products.storeId),
      ),
    )
    .where(
      and(
        eq(productCollections.storeId, store.id),
        eq(products.status, "active"),
      ),
    );
  if (filled.length === 0) return [];

  const rows = await db.query.collections.findMany({
    columns: { id: true },
    where: and(
      eq(collections.storeId, store.id),
      inArray(
        collections.id,
        filled.map((row) => row.id),
      ),
    ),
    orderBy: [asc(collections.position), asc(collections.createdAt)],
    with: {
      translations: {
        columns: { locale: true, name: true, slug: true },
        orderBy: [asc(collectionTranslations.locale)],
      },
    },
  });

  return rows.flatMap((row) => {
    const translation = pickTranslation(
      row.translations,
      locale,
      store.defaultLocale,
    );
    if (!translation) return [];
    return [
      {
        id: row.id,
        name: translation.name,
        locale: translation.locale,
        slug: translation.slug,
      },
    ];
  });
}

/** Finds a collection by its slug in a locale or the store's default locale, with its active products in the collection's order and its slug in each of the store's locales. */
export async function getStoreCollection(
  db: Database,
  store: StorefrontStore,
  locale: string,
  slug: string,
) {
  const matches = await db
    .select({
      collectionId: collectionTranslations.collectionId,
      locale: collectionTranslations.locale,
    })
    .from(collectionTranslations)
    .where(
      and(
        eq(collectionTranslations.storeId, store.id),
        eq(collectionTranslations.slug, slug),
      ),
    )
    .orderBy(asc(collectionTranslations.locale));
  const match = pickTranslation(matches, locale, store.defaultLocale);
  if (!match) return undefined;

  const collection = await db.query.collections.findFirst({
    columns: { id: true },
    where: and(
      eq(collections.id, match.collectionId),
      eq(collections.storeId, store.id),
    ),
    with: {
      translations: {
        columns: { locale: true, name: true, description: true, slug: true },
        orderBy: [asc(collectionTranslations.locale)],
      },
      products: {
        columns: { productId: true },
        orderBy: [asc(productCollections.position)],
      },
    },
  });
  if (!collection) return undefined;

  const translation = pickTranslation(
    collection.translations,
    locale,
    store.defaultLocale,
  );
  if (!translation) return undefined;
  const fallback = pickTranslation(
    collection.translations,
    store.defaultLocale,
    store.defaultLocale,
  );

  const slugs: Record<string, string> = {};
  for (const storeLocale of store.locales) {
    const localized = pickTranslation(
      collection.translations,
      storeLocale,
      store.defaultLocale,
    );
    if (localized) slugs[storeLocale] = localized.slug;
  }

  const productIds = collection.products.map((item) => item.productId);
  const tiles = await loadProductTiles(db, store, locale, productIds);

  return {
    id: collection.id,
    name: translation.name,
    locale: translation.locale,
    description: translation.description ?? fallback?.description ?? null,
    descriptionLocale:
      translation.description === null && fallback
        ? fallback.locale
        : translation.locale,
    slug: translation.slug,
    slugs,
    products: inIdOrder(tiles, productIds),
  };
}

const maxSearchTerms = 8;
const maxSearchResults = 60;
const minTypoLength = 3;
const typoThreshold = 0.51;

/** Splits a shopper's search into at most eight words of letters, marks and digits. */
export function getSearchTerms(query: string) {
  return query
    .normalize("NFC")
    .toLocaleLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean)
    .slice(0, maxSearchTerms);
}

/** Searches the names and descriptions of a store's active products in a locale and the store's default locale, matching each word as a prefix and names despite small typos, best matches first. */
export async function searchStoreProducts(
  db: Database,
  store: StorefrontStore,
  locale: string,
  query: string,
  { limit = maxSearchResults }: { limit?: number } = {},
) {
  const terms = getSearchTerms(query);
  if (terms.length === 0) return [];

  const text = terms.join(" ");
  const prefixes = terms.map((term) => `${term}:*`).join(" & ");
  const locales = [...new Set([locale, store.defaultLocale])];
  const localeMatches = locales.map((code) => {
    const config = searchConfig(sql`${code}`);
    const termMatches = terms.map((term) => {
      const tsquery = sql`to_tsquery(${config}, ${`${term}:*`})`;
      const wordMatch = sql`numnode(${tsquery}) = 0 or ${productTranslations.searchDocument} @@ (${tsquery} || to_tsquery('simple', ${`${term}:*`}))`;
      return term.length >= minTypoLength
        ? sql`(${wordMatch} or ${productTranslations.name} %> ${term})`
        : sql`(${wordMatch})`;
    });
    return and(
      eq(productTranslations.locale, code),
      sql`numnode(to_tsquery(${config}, ${prefixes})) > 0`,
      ...termMatches,
    );
  });
  const config = searchConfig(productTranslations.locale);
  const tsquery = sql`(to_tsquery(${config}, ${prefixes}) || to_tsquery('simple', ${prefixes}))`;
  const rank = sql<number>`max(ts_rank(${productTranslations.searchDocument}, ${tsquery}) + word_similarity(${text}, ${productTranslations.name}))`;

  const matches = await db.transaction(async (tx) => {
    await tx.execute(
      sql`select set_config('pg_trgm.word_similarity_threshold', ${String(typoThreshold)}, true)`,
    );
    return tx
      .select({ id: productTranslations.productId })
      .from(productTranslations)
      .innerJoin(
        products,
        and(
          eq(products.id, productTranslations.productId),
          eq(products.storeId, productTranslations.storeId),
        ),
      )
      .where(
        and(
          eq(productTranslations.storeId, store.id),
          eq(products.status, "active"),
          or(...localeMatches),
        ),
      )
      .groupBy(productTranslations.productId)
      .orderBy(sql`${rank} desc`, asc(productTranslations.productId))
      .limit(limit);
  });

  const ids = matches.map((match) => match.id);
  return inIdOrder(await loadProductTiles(db, store, locale, ids), ids);
}

/** Finds an active product by its slug in a locale or the store's default locale, with its slug in each of the store's locales. */
export async function getStoreProduct(
  db: Database,
  store: StorefrontStore,
  locale: string,
  slug: string,
) {
  const matches = await db
    .select({
      productId: productTranslations.productId,
      locale: productTranslations.locale,
    })
    .from(productTranslations)
    .innerJoin(products, eq(products.id, productTranslations.productId))
    .where(
      and(
        eq(productTranslations.storeId, store.id),
        eq(productTranslations.slug, slug),
        eq(products.status, "active"),
      ),
    )
    .orderBy(asc(productTranslations.locale));
  const match = pickTranslation(matches, locale, store.defaultLocale);
  if (!match) return undefined;

  const product = await db.query.products.findFirst({
    columns: { id: true },
    where: eq(products.id, match.productId),
    with: {
      translations: {
        columns: {
          locale: true,
          name: true,
          description: true,
          slug: true,
          seoTitle: true,
          seoDescription: true,
        },
        orderBy: [asc(productTranslations.locale)],
      },
      variants: {
        columns: { id: true, name: true, price: true, inventory: true },
        orderBy: (variants) => [asc(variants.position)],
        with: {
          translations: {
            columns: { locale: true, name: true },
            where: eq(variantTranslations.locale, locale),
          },
        },
      },
      images: { columns: imageColumns, orderBy: imageOrder },
      options: {
        columns: { name: true },
        orderBy: [asc(productOptions.position)],
        with: {
          translations: {
            columns: { name: true },
            where: eq(productOptionTranslations.locale, locale),
          },
        },
      },
    },
  });
  if (!product) return undefined;
  const ratings = await listProductRatings(db, store.id, [product.id]);

  const translation = pickTranslation(
    product.translations,
    locale,
    store.defaultLocale,
  );
  if (!translation) return undefined;
  const fallback = pickTranslation(
    product.translations,
    store.defaultLocale,
    store.defaultLocale,
  );

  const slugs: Record<string, string> = {};
  for (const storeLocale of store.locales) {
    const localized = pickTranslation(
      product.translations,
      storeLocale,
      store.defaultLocale,
    );
    if (localized) slugs[storeLocale] = localized.slug;
  }

  return {
    id: product.id,
    name: translation.name,
    locale: translation.locale,
    description: translation.description ?? fallback?.description ?? null,
    descriptionLocale:
      translation.description === null && fallback
        ? fallback.locale
        : translation.locale,
    slug: translation.slug,
    slugs,
    seoTitle: translation.seoTitle,
    seoDescription: translation.seoDescription,
    variants: product.variants.map(({ translations, ...variant }) => ({
      ...variant,
      name: pickVariantName({ name: variant.name, translations }, locale),
    })),
    optionNames: product.options.map(
      (option) => option.translations[0]?.name ?? option.name,
    ),
    images: product.images,
    rating: ratings.get(product.id) ?? null,
  };
}

/** Lists the total stock of each of a store's active products. */
export async function listProductStock(db: Database, storeId: string) {
  return db
    .select({
      id: products.id,
      stock: sql<number>`coalesce(sum(${variants.inventory}), 0)::int`,
    })
    .from(products)
    .innerJoin(
      variants,
      and(
        eq(variants.productId, products.id),
        eq(variants.storeId, products.storeId),
      ),
    )
    .where(and(eq(products.storeId, storeId), eq(products.status, "active")))
    .groupBy(products.id);
}

/** Loads whether a store can take payments. */
export async function getStoreCanAcceptPayments(db: Database, storeId: string) {
  const [row] = await db
    .select({ canAcceptPayments: stores.canAcceptPayments })
    .from(stores)
    .where(eq(stores.id, storeId));
  return row?.canAcceptPayments ?? false;
}

/** Whether a store reminds buyers who leave checkout and asked for it on the cart page. */
export async function getStoreHasCartReminders(db: Database, storeId: string) {
  const [row] = await db
    .select({ isOn: stores.hasAbandonedCartReminders })
    .from(stores)
    .where(eq(stores.id, storeId));
  return row?.isOn ?? false;
}

/** Loads the stock of each variant of a store's product, and whether the store can take payments. */
export async function getProductStock(
  db: Database,
  storeId: string,
  productId: string,
) {
  const rows = await db
    .select({
      canAcceptPayments: stores.canAcceptPayments,
      variantId: variants.id,
      inventory: variants.inventory,
    })
    .from(stores)
    .leftJoin(
      variants,
      and(eq(variants.storeId, stores.id), eq(variants.productId, productId)),
    )
    .where(eq(stores.id, storeId));
  return {
    canAcceptPayments: rows[0]?.canAcceptPayments ?? false,
    inventory: Object.fromEntries(
      rows.flatMap((row) =>
        row.variantId === null ? [] : [[row.variantId, row.inventory]],
      ),
    ),
  };
}

export interface StorefrontLink {
  id: string;
  label: string;
  labelLocale: string;
  href: string;
  isExternal: boolean;
}

export interface StorefrontFooterColumn {
  heading: string;
  headingLocale: string;
  links: StorefrontLink[];
}

export interface StorefrontSocialLink {
  platform: SocialPlatform;
  label: string;
  shortLabel: string;
  href: string;
}

/** Loads a store's visible header menu, footer columns and social links resolved for a buyer's locale. */
export async function getStoreNavigation(
  db: Database,
  store: StorefrontStore,
  locale: string,
): Promise<{
  headerLinks: StorefrontLink[];
  footerColumns: StorefrontFooterColumn[];
  socialLinks: StorefrontSocialLink[];
}> {
  const rows = await db.query.storeLinks.findMany({
    where: and(
      eq(storeLinks.storeId, store.id),
      eq(storeLinks.isVisible, true),
    ),
    orderBy: [
      asc(storeLinks.groupPosition),
      asc(storeLinks.position),
      asc(storeLinks.createdAt),
    ],
    with: {
      page: {
        columns: { id: true, isVisible: true },
        with: {
          translations: {
            columns: { locale: true, title: true, slug: true },
            orderBy: [asc(storePageTranslations.locale)],
          },
        },
      },
      collection: {
        columns: { id: true },
        with: {
          translations: {
            columns: { locale: true, name: true, slug: true },
            orderBy: [asc(collectionTranslations.locale)],
          },
        },
      },
      product: {
        columns: { id: true, status: true },
        with: {
          translations: {
            columns: { locale: true, name: true, slug: true },
            orderBy: [asc(productTranslations.locale)],
          },
        },
      },
    },
  });

  function resolveLink(row: (typeof rows)[number]): StorefrontLink | null {
    const explicitLabel = row.labels?.[locale]?.trim();
    if (row.targetKind === "page") {
      if (!row.page || !row.page.isVisible) return null;
      const translation = pickTranslation(
        row.page.translations,
        locale,
        store.defaultLocale,
      );
      if (!translation) return null;
      const defaultTranslation = pickTranslation(
        row.page.translations,
        store.defaultLocale,
        store.defaultLocale,
      );
      const useTargetTitle =
        !explicitLabel &&
        (!row.label ||
          (translation.locale !== store.defaultLocale &&
            row.label === defaultTranslation?.title));
      return {
        id: row.id,
        label:
          explicitLabel || (useTargetTitle ? translation.title : row.label),
        labelLocale: explicitLabel
          ? locale
          : useTargetTitle
            ? translation.locale
            : store.defaultLocale,
        href: `/pages/${encodeURIComponent(translation.slug)}`,
        isExternal: false,
      };
    }

    if (row.targetKind === "collection") {
      if (!row.collection) return null;
      const translation = pickTranslation(
        row.collection.translations,
        locale,
        store.defaultLocale,
      );
      if (!translation) return null;
      const defaultTranslation = pickTranslation(
        row.collection.translations,
        store.defaultLocale,
        store.defaultLocale,
      );
      const useTargetName =
        !explicitLabel &&
        (!row.label ||
          (translation.locale !== store.defaultLocale &&
            row.label === defaultTranslation?.name));
      return {
        id: row.id,
        label: explicitLabel || (useTargetName ? translation.name : row.label),
        labelLocale: explicitLabel
          ? locale
          : useTargetName
            ? translation.locale
            : store.defaultLocale,
        href: `/collections/${encodeURIComponent(translation.slug)}`,
        isExternal: false,
      };
    }

    if (row.targetKind === "product") {
      if (!row.product || row.product.status !== "active") return null;
      const translation = pickTranslation(
        row.product.translations,
        locale,
        store.defaultLocale,
      );
      if (!translation) return null;
      const defaultTranslation = pickTranslation(
        row.product.translations,
        store.defaultLocale,
        store.defaultLocale,
      );
      const useTargetName =
        !explicitLabel &&
        (!row.label ||
          (translation.locale !== store.defaultLocale &&
            row.label === defaultTranslation?.name));
      return {
        id: row.id,
        label: explicitLabel || (useTargetName ? translation.name : row.label),
        labelLocale: explicitLabel
          ? locale
          : useTargetName
            ? translation.locale
            : store.defaultLocale,
        href: `/${encodeURIComponent(translation.slug)}`,
        isExternal: false,
      };
    }

    if (row.targetKind === "path" && row.url) {
      return {
        id: row.id,
        label: explicitLabel || row.label,
        labelLocale: explicitLabel ? locale : store.defaultLocale,
        href: row.url,
        isExternal: false,
      };
    }

    if (row.targetKind === "url" && row.url) {
      return {
        id: row.id,
        label: explicitLabel || row.label,
        labelLocale: explicitLabel ? locale : store.defaultLocale,
        href: row.url,
        isExternal: true,
      };
    }

    return null;
  }

  const headerLinks: StorefrontLink[] = [];
  const footerMap = new Map<
    string,
    {
      heading: string;
      headingLocale: string;
      groupPosition: number;
      links: StorefrontLink[];
    }
  >();
  const socialLinks: StorefrontSocialLink[] = [];

  for (const row of rows) {
    if (row.placement === "social") {
      if (
        row.url &&
        socialPlatforms.includes(row.groupName as SocialPlatform)
      ) {
        const platform = row.groupName as SocialPlatform;
        socialLinks.push({
          platform,
          label: socialPlatformMeta[platform].label,
          shortLabel: socialPlatformMeta[platform].shortLabel,
          href: row.url,
        });
      }
      continue;
    }

    const link = resolveLink(row);
    if (!link) continue;

    if (row.placement === "header") {
      headerLinks.push(link);
    } else if (row.placement === "footer") {
      const baseHeading = row.groupName ?? "";
      const explicitHeading = row.groupLabels?.[locale]?.trim();
      const heading = explicitHeading || baseHeading;
      const headingLocale = explicitHeading ? locale : store.defaultLocale;
      const key = `${row.groupPosition}:${baseHeading}`;
      let column = footerMap.get(key);
      if (!column) {
        column = {
          heading,
          headingLocale,
          groupPosition: row.groupPosition,
          links: [],
        };
        footerMap.set(key, column);
      } else if (explicitHeading && column.headingLocale !== locale) {
        column.heading = explicitHeading;
        column.headingLocale = locale;
      }
      column.links.push(link);
    }
  }

  const footerColumns = [...footerMap.values()]
    .filter((column) => column.links.length > 0)
    .sort((a, b) => a.groupPosition - b.groupPosition)
    .map(({ heading, headingLocale, links }) => ({
      heading,
      headingLocale,
      links,
    }));

  return { headerLinks, footerColumns, socialLinks };
}

/** Finds a visible store page by its slug in a locale or the store's default locale, with its slug in each store locale. */
export async function getStorePage(
  db: Database,
  store: StorefrontStore,
  locale: string,
  slug: string,
) {
  const matches = await db
    .select({
      pageId: storePageTranslations.pageId,
      locale: storePageTranslations.locale,
    })
    .from(storePageTranslations)
    .innerJoin(
      storePages,
      and(
        eq(storePages.id, storePageTranslations.pageId),
        eq(storePages.storeId, storePageTranslations.storeId),
      ),
    )
    .where(
      and(
        eq(storePageTranslations.storeId, store.id),
        eq(storePageTranslations.slug, slug),
        eq(storePages.isVisible, true),
      ),
    )
    .orderBy(asc(storePageTranslations.locale));
  const match = pickTranslation(matches, locale, store.defaultLocale);
  if (!match) return undefined;

  const page = await db.query.storePages.findFirst({
    columns: { id: true, updatedAt: true },
    where: and(
      eq(storePages.id, match.pageId),
      eq(storePages.storeId, store.id),
      eq(storePages.isVisible, true),
    ),
    with: {
      translations: {
        columns: { locale: true, title: true, slug: true, body: true },
        orderBy: [asc(storePageTranslations.locale)],
      },
    },
  });
  if (!page) return undefined;

  const translation = pickTranslation(
    page.translations,
    locale,
    store.defaultLocale,
  );
  if (!translation) return undefined;
  const fallback = pickTranslation(
    page.translations,
    store.defaultLocale,
    store.defaultLocale,
  );

  const slugs: Record<string, string> = {};
  for (const storeLocale of store.locales) {
    const localized = pickTranslation(
      page.translations,
      storeLocale,
      store.defaultLocale,
    );
    if (localized) slugs[storeLocale] = localized.slug;
  }

  const hasBody = translation.body.trim().length > 0;
  return {
    id: page.id,
    title: translation.title,
    locale: translation.locale,
    body: hasBody ? translation.body : (fallback?.body ?? ""),
    bodyLocale: !hasBody && fallback ? fallback.locale : translation.locale,
    slug: translation.slug,
    slugs,
    updatedAt: page.updatedAt,
  };
}

/** Lists a store's visible policy pages of the given kinds, in that order, with each page's title and slug in a locale or the store's default locale. */
export async function listStorePolicyPages(
  db: Database,
  store: StorefrontStore,
  locale: string,
  kinds: StorePageKind[],
) {
  if (kinds.length === 0) return [];
  const pages = await db.query.storePages.findMany({
    columns: { kind: true },
    where: and(
      eq(storePages.storeId, store.id),
      eq(storePages.isVisible, true),
      inArray(storePages.kind, kinds),
    ),
    with: {
      translations: {
        columns: { locale: true, title: true, slug: true },
        orderBy: [asc(storePageTranslations.locale)],
      },
    },
  });

  return kinds.flatMap((kind) => {
    const page = pages.find((item) => item.kind === kind);
    const translation =
      page && pickTranslation(page.translations, locale, store.defaultLocale);
    return translation
      ? [
          {
            kind,
            title: translation.title,
            slug: translation.slug,
            locale: translation.locale,
          },
        ]
      : [];
  });
}

/** Lists the active stores served on a platform subdomain rather than a verified custom domain. */
export async function listSubdomainSitemapStores(db: Database) {
  const rows = await db
    .select({
      slug: stores.slug,
      updatedAt: stores.updatedAt,
      verifiedDomain: storeVerifiedDomain,
    })
    .from(stores)
    .where(isNull(stores.archivedAt))
    .orderBy(asc(stores.slug));
  return rows
    .filter((row) => !row.verifiedDomain)
    .map(({ slug, updatedAt }) => ({ slug, updatedAt }));
}

/** Lists a store's active products, filled collections and visible pages with their localized slugs for its sitemap. */
export async function listStoreSitemapEntries(
  db: Database,
  store: StorefrontStore,
) {
  const [productRows, collectionRows, pageRows] = await Promise.all([
    db.query.products.findMany({
      columns: { id: true, updatedAt: true },
      where: and(eq(products.storeId, store.id), eq(products.status, "active")),
      with: {
        translations: {
          columns: { locale: true, slug: true },
          orderBy: [asc(productTranslations.locale)],
        },
        variants: { columns: { id: true }, limit: 1 },
      },
    }),
    db.query.collections.findMany({
      columns: { id: true, updatedAt: true },
      where: eq(collections.storeId, store.id),
      orderBy: [asc(collections.position), asc(collections.createdAt)],
      with: {
        translations: {
          columns: { locale: true, slug: true },
          orderBy: [asc(collectionTranslations.locale)],
        },
      },
    }),
    db.query.storePages.findMany({
      columns: { id: true, updatedAt: true },
      where: and(
        eq(storePages.storeId, store.id),
        eq(storePages.isVisible, true),
      ),
      orderBy: [asc(storePages.position), asc(storePages.createdAt)],
      with: {
        translations: {
          columns: { locale: true, slug: true },
          orderBy: [asc(storePageTranslations.locale)],
        },
      },
    }),
  ]);

  function toSlugs(translations: { locale: string; slug: string }[]) {
    const slugs: Record<string, string> = {};
    for (const storeLocale of store.locales) {
      const localized = pickTranslation(
        translations,
        storeLocale,
        store.defaultLocale,
      );
      if (localized) slugs[storeLocale] = localized.slug;
    }
    return slugs;
  }

  return {
    products: productRows.flatMap((row) =>
      row.variants.length > 0 && row.translations.length > 0
        ? [{ slugs: toSlugs(row.translations), updatedAt: row.updatedAt }]
        : [],
    ),
    collections: collectionRows.flatMap((row) =>
      row.translations.length > 0
        ? [{ slugs: toSlugs(row.translations), updatedAt: row.updatedAt }]
        : [],
    ),
    pages: pageRows.flatMap((row) =>
      row.translations.length > 0
        ? [{ slugs: toSlugs(row.translations), updatedAt: row.updatedAt }]
        : [],
    ),
  };
}
