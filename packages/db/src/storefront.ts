import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";

import type { Database } from "./index.ts";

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
  stores,
  variants,
  variantTranslations,
} from "./schema/index.ts";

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
      canAcceptPayments: true,
      isDemo: true,
      logo: true,
      accentColor: true,
      style: true,
      colorMode: true,
      accentStrength: true,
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
      variants: { columns: { id: true, price: true, inventory: true } },
      images: { columns: imageColumns, orderBy: imageOrder, limit: 1 },
    },
  });

  return rows.flatMap((row) => {
    const translation = pickTranslation(
      row.translations,
      locale,
      store.defaultLocale,
    );
    if (!translation || row.variants.length === 0) return [];

    const prices = row.variants.map((variant) => variant.price);
    const stock = row.variants.reduce(
      (sum, variant) => sum + variant.inventory,
      0,
    );

    return [
      {
        id: row.id,
        name: translation.name,
        locale: translation.locale,
        slug: translation.slug,
        price: Math.min(...prices),
        hasMultiplePrices: new Set(prices).size > 1,
        singleVariantId: row.variants.length === 1 ? row.variants[0]!.id : null,
        stock,
        isSoldOut: stock === 0,
        image: row.images[0] ?? null,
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

const searchConfigs: Record<string, string> = {
  en: "english",
  es: "spanish",
  de: "german",
  ar: "arabic",
};

const maxSearchTerms = 8;
const maxSearchResults = 60;

/** Splits a shopper's search into at most eight words of letters, marks and digits. */
export function getSearchTerms(query: string) {
  return query
    .normalize("NFC")
    .toLocaleLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter(Boolean)
    .slice(0, maxSearchTerms);
}

function searchConfig(locale: typeof productTranslations.locale) {
  const cases = Object.entries(searchConfigs).map(
    ([code, config]) =>
      sql`when ${code} then ${sql.raw(`'${config}'`)}::regconfig`,
  );
  return sql`(case ${locale} ${sql.join(cases, sql` `)} else 'simple'::regconfig end)`;
}

/** Searches the names and descriptions of a store's active products in a locale and the store's default locale, matching each word as a prefix, best matches first. */
export async function searchStoreProducts(
  db: Database,
  store: StorefrontStore,
  locale: string,
  query: string,
) {
  const terms = getSearchTerms(query);
  if (terms.length === 0) return [];

  const config = searchConfig(productTranslations.locale);
  const document = sql`setweight(to_tsvector(${config}, ${productTranslations.name}), 'A') || setweight(to_tsvector(${config}, coalesce(${productTranslations.description}, '')), 'B')`;
  const prefixes = terms.map((term) => `${term}:*`).join(" & ");
  const tsquery = sql`to_tsquery(${config}, ${prefixes})`;
  const plainDocument = sql`setweight(to_tsvector('simple', ${productTranslations.name}), 'A') || setweight(to_tsvector('simple', coalesce(${productTranslations.description}, '')), 'B')`;
  const plainQuery = sql`to_tsquery('simple', ${prefixes})`;
  const rank = sql<number>`max(ts_rank(${document}, ${tsquery}))`;
  const plainRank = sql<number>`max(ts_rank(${plainDocument}, ${plainQuery}))`;

  const matches = await db
    .select({ id: productTranslations.productId, rank })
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
        inArray(productTranslations.locale, [locale, store.defaultLocale]),
        sql`numnode(${tsquery}) > 0`,
        sql`(${document} @@ ${tsquery} or ${plainDocument} @@ ${plainQuery})`,
      ),
    )
    .groupBy(productTranslations.productId)
    .orderBy(
      sql`${rank} desc`,
      sql`${plainRank} desc`,
      asc(productTranslations.productId),
    )
    .limit(maxSearchResults);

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
