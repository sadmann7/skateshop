import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";

import type { Database } from "./index.ts";

import {
  productImages,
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

/** Lists a store's active products in a locale, falling back to the store's default locale or any saved translation. */
export async function listStoreProducts(
  db: Database,
  store: StorefrontStore,
  locale: string,
) {
  const rows = await db.query.products.findMany({
    columns: { id: true, createdAt: true },
    where: and(eq(products.storeId, store.id), eq(products.status, "active")),
    with: {
      translations: {
        columns: { locale: true, name: true, slug: true },
        orderBy: [asc(productTranslations.locale)],
      },
      variants: { columns: { price: true, inventory: true } },
      images: { columns: imageColumns, orderBy: imageOrder, limit: 1 },
    },
  });

  const collator = new Intl.Collator(locale);

  return rows
    .flatMap((row) => {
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
          stock,
          isSoldOut: stock === 0,
          image: row.images[0] ?? null,
          createdAt: row.createdAt,
        },
      ];
    })
    .sort((a, b) => collator.compare(a.name, b.name));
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
        columns: { locale: true, name: true, description: true, slug: true },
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
    variants: product.variants.map(({ translations, ...variant }) => ({
      ...variant,
      name: pickVariantName({ name: variant.name, translations }, locale),
    })),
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
