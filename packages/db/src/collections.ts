import { and, asc, count, eq, inArray, max, ne, notInArray } from "drizzle-orm";

import type { Database } from "./index.ts";

import {
  collections,
  collectionTranslations,
  productCollections,
  productImages,
  products,
  productTranslations,
} from "./schema/index.ts";

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export interface CollectionTranslationInput {
  locale: string;
  /** The collection's name in this locale, or empty to remove the translation so the store falls back to the default locale. */
  name: string;
  description: string | null;
  slug: string;
}

export interface CollectionInput {
  locale: string;
  name: string;
  description: string | null;
  slug: string;
  /** Translations into the store's other locales, saved with the collection. */
  translations?: CollectionTranslationInput[];
}

export type SaveCollectionResult =
  | { collectionId: string; error?: undefined }
  | {
      collectionId?: undefined;
      error: "not-found" | "slug-taken";
      /** The locale whose URL another collection already uses, when the clash is in a translation. */
      locale?: string;
    };

type SaveCollectionErrorCode = Exclude<
  SaveCollectionResult["error"],
  undefined
>;

function saveCollectionError(code: SaveCollectionErrorCode, locale?: string) {
  return Object.assign(new Error(code), {
    saveCollectionCode: code,
    saveCollectionLocale: locale,
  });
}

function getSaveCollectionError(error: unknown) {
  if (error instanceof Error && "saveCollectionCode" in error) {
    const { saveCollectionCode, saveCollectionLocale } = error as ReturnType<
      typeof saveCollectionError
    >;
    return saveCollectionLocale
      ? { error: saveCollectionCode, locale: saveCollectionLocale }
      : { error: saveCollectionCode };
  }
  return null;
}

function isSlugConstraintError(error: unknown) {
  for (let current = error; current instanceof Error;) {
    const { code, constraint } = current as Error & {
      code?: string;
      constraint?: string;
    };
    if (
      (code === "23505" || code === "23P01") &&
      constraint?.startsWith("collection_translations")
    ) {
      return true;
    }
    current = current.cause;
  }
  return false;
}

function pickTranslation<T extends { locale: string }>(
  translations: T[],
  locale: string,
) {
  return translations.find((item) => item.locale === locale) ?? translations[0];
}

/** Lists a store's collections in their store order, named in the given locale, with how many products each holds. */
export async function listOwnerCollections(
  db: Database,
  storeId: string,
  locale: string,
) {
  const [rows, counts] = await Promise.all([
    db.query.collections.findMany({
      columns: { id: true, updatedAt: true },
      where: eq(collections.storeId, storeId),
      orderBy: [asc(collections.position), asc(collections.createdAt)],
      with: {
        translations: {
          columns: { locale: true, name: true, slug: true },
          orderBy: [asc(collectionTranslations.locale)],
        },
      },
    }),
    db
      .select({
        collectionId: productCollections.collectionId,
        productCount: count(),
      })
      .from(productCollections)
      .where(eq(productCollections.storeId, storeId))
      .groupBy(productCollections.collectionId),
  ]);
  const productCounts = new Map(
    counts.map((row) => [row.collectionId, row.productCount]),
  );

  return rows.map((row) => {
    const translation = pickTranslation(row.translations, locale);
    return {
      id: row.id,
      name: translation?.name ?? "",
      slug: translation?.slug ?? "",
      translatedLocales: row.translations.map((item) => item.locale),
      productCount: productCounts.get(row.id) ?? 0,
      updatedAt: row.updatedAt,
    };
  });
}

export type OwnerCollectionListItem = Awaited<
  ReturnType<typeof listOwnerCollections>
>[number];

/** Loads one collection of a store with its translation in the given locale, its other translations, and its products in order. */
export async function getOwnerCollection(
  db: Database,
  storeId: string,
  collectionId: string,
  locale: string,
) {
  const collection = await db.query.collections.findFirst({
    columns: { id: true },
    where: and(
      eq(collections.id, collectionId),
      eq(collections.storeId, storeId),
    ),
    with: {
      translations: {
        columns: { locale: true, name: true, description: true, slug: true },
        orderBy: [asc(collectionTranslations.locale)],
      },
      products: {
        columns: { productId: true },
        orderBy: [
          asc(productCollections.position),
          asc(productCollections.createdAt),
        ],
        with: {
          product: {
            columns: { id: true, status: true },
            with: {
              translations: { columns: { locale: true, name: true } },
              images: {
                columns: { url: true },
                orderBy: [
                  asc(productImages.position),
                  asc(productImages.createdAt),
                ],
                limit: 1,
              },
            },
          },
        },
      },
    },
  });
  if (!collection) return undefined;

  const translation = collection.translations.find(
    (item) => item.locale === locale,
  );
  return {
    id: collection.id,
    name: translation?.name ?? "",
    description: translation?.description ?? null,
    slug: translation?.slug ?? "",
    translations: collection.translations.filter(
      (item) => item.locale !== locale,
    ),
    products: collection.products.map(({ product }) => ({
      id: product.id,
      status: product.status,
      name: pickTranslation(product.translations, locale)?.name ?? "",
      imageUrl: product.images[0]?.url ?? null,
    })),
  };
}

export type OwnerCollection = NonNullable<
  Awaited<ReturnType<typeof getOwnerCollection>>
>;

/** Lists the store's products that aren't archived, named in the given locale, for adding to a collection. */
export async function listCollectionProductOptions(
  db: Database,
  storeId: string,
  locale: string,
) {
  const rows = await db.query.products.findMany({
    columns: { id: true, status: true },
    where: and(eq(products.storeId, storeId), ne(products.status, "archived")),
    with: {
      translations: {
        columns: { locale: true, name: true },
        orderBy: [asc(productTranslations.locale)],
      },
      images: {
        columns: { url: true },
        orderBy: [asc(productImages.position), asc(productImages.createdAt)],
        limit: 1,
      },
    },
  });
  return rows
    .map((row) => ({
      id: row.id,
      status: row.status,
      name: pickTranslation(row.translations, locale)?.name ?? "",
      imageUrl: row.images[0]?.url ?? null,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, locale));
}

export type CollectionProductOption = Awaited<
  ReturnType<typeof listCollectionProductOptions>
>[number];

/** Creates a collection, or updates the one with the given ID, with its translation in one locale and any translations into other locales. */
export async function saveCollection(
  db: Database,
  storeId: string,
  collectionId: string | null,
  input: CollectionInput,
): Promise<SaveCollectionResult> {
  try {
    return await db.transaction(async (tx) => {
      let savedId = collectionId;
      if (savedId) {
        const [updated] = await tx
          .update(collections)
          .set({ updatedAt: new Date() })
          .where(
            and(eq(collections.id, savedId), eq(collections.storeId, storeId)),
          )
          .returning({ id: collections.id });
        if (!updated) throw saveCollectionError("not-found");
      } else {
        const [last] = await tx
          .select({ position: max(collections.position) })
          .from(collections)
          .where(eq(collections.storeId, storeId));
        const [created] = await tx
          .insert(collections)
          .values({ storeId, position: (last?.position ?? -1) + 1 })
          .returning({ id: collections.id });
        if (!created) throw saveCollectionError("not-found");
        savedId = created.id;
      }

      await saveTranslation(tx, storeId, savedId, input, false);
      for (const translation of input.translations ?? []) {
        if (translation.locale === input.locale) continue;
        await saveTranslation(tx, storeId, savedId, translation, true);
      }

      return { collectionId: savedId };
    });
  } catch (error) {
    const known = getSaveCollectionError(error);
    if (known) return known;
    if (isSlugConstraintError(error)) return { error: "slug-taken" };
    throw error;
  }
}

async function saveTranslation(
  tx: Transaction,
  storeId: string,
  collectionId: string,
  translation: CollectionTranslationInput,
  isOptional: boolean,
) {
  const { locale } = translation;
  if (!translation.name && isOptional) {
    await tx
      .delete(collectionTranslations)
      .where(
        and(
          eq(collectionTranslations.collectionId, collectionId),
          eq(collectionTranslations.storeId, storeId),
          eq(collectionTranslations.locale, locale),
        ),
      );
    return;
  }

  const [clash] = await tx
    .select({ collectionId: collectionTranslations.collectionId })
    .from(collectionTranslations)
    .where(
      and(
        eq(collectionTranslations.storeId, storeId),
        eq(collectionTranslations.slug, translation.slug),
        ne(collectionTranslations.collectionId, collectionId),
      ),
    )
    .limit(1);
  if (clash) {
    throw saveCollectionError("slug-taken", isOptional ? locale : undefined);
  }

  const values = {
    name: translation.name,
    description: translation.description,
    slug: translation.slug,
  };
  await tx
    .insert(collectionTranslations)
    .values({ collectionId, storeId, locale, ...values })
    .onConflictDoUpdate({
      target: [
        collectionTranslations.collectionId,
        collectionTranslations.locale,
      ],
      set: values,
    });
}

/** Deletes a collection. Its products stay in the store. */
export async function deleteCollection(
  db: Database,
  storeId: string,
  collectionId: string,
) {
  const [deleted] = await db
    .delete(collections)
    .where(
      and(eq(collections.id, collectionId), eq(collections.storeId, storeId)),
    )
    .returning({ id: collections.id });
  return Boolean(deleted);
}

/** Puts a store's collections in the given order, which has to list each of its collections once. */
export async function reorderCollections(
  db: Database,
  storeId: string,
  collectionIds: string[],
) {
  return db.transaction(async (tx) => {
    const current = await tx
      .select({ id: collections.id })
      .from(collections)
      .where(eq(collections.storeId, storeId))
      .for("update");
    const currentIds = new Set(current.map((row) => row.id));
    if (
      collectionIds.length !== currentIds.size ||
      new Set(collectionIds).size !== collectionIds.length ||
      collectionIds.some((id) => !currentIds.has(id))
    ) {
      return false;
    }

    for (const [position, id] of collectionIds.entries()) {
      await tx
        .update(collections)
        .set({ position })
        .where(and(eq(collections.id, id), eq(collections.storeId, storeId)));
    }
    return true;
  });
}

/** Sets which products a collection holds and their order, replacing its current list. */
export async function setCollectionProducts(
  db: Database,
  storeId: string,
  collectionId: string,
  productIds: string[],
) {
  if (new Set(productIds).size !== productIds.length) return false;

  return db.transaction(async (tx) => {
    const [collection] = await tx
      .select({ id: collections.id })
      .from(collections)
      .where(
        and(eq(collections.id, collectionId), eq(collections.storeId, storeId)),
      )
      .for("update");
    if (!collection) return false;

    if (productIds.length > 0) {
      const [owned] = await tx
        .select({ count: count() })
        .from(products)
        .where(
          and(eq(products.storeId, storeId), inArray(products.id, productIds)),
        );
      if (owned?.count !== productIds.length) return false;
    }

    await tx
      .delete(productCollections)
      .where(
        and(
          eq(productCollections.collectionId, collectionId),
          eq(productCollections.storeId, storeId),
          productIds.length > 0
            ? notInArray(productCollections.productId, productIds)
            : undefined,
        ),
      );
    for (const [position, productId] of productIds.entries()) {
      await tx
        .insert(productCollections)
        .values({ collectionId, productId, storeId, position })
        .onConflictDoUpdate({
          target: [
            productCollections.collectionId,
            productCollections.productId,
          ],
          set: { position },
        });
    }
    await tx
      .update(collections)
      .set({ updatedAt: new Date() })
      .where(eq(collections.id, collectionId));
    return true;
  });
}

/** Lists the IDs of the collections a product is in. */
export async function getProductCollectionIds(
  db: Database,
  storeId: string,
  productId: string,
) {
  const rows = await db
    .select({ collectionId: productCollections.collectionId })
    .from(productCollections)
    .where(
      and(
        eq(productCollections.productId, productId),
        eq(productCollections.storeId, storeId),
      ),
    );
  return rows.map((row) => row.collectionId);
}

/** Puts a product in exactly the given collections, adding it at the end of the ones it joins. */
export async function setProductCollections(
  db: Database,
  storeId: string,
  productId: string,
  collectionIds: string[],
) {
  if (new Set(collectionIds).size !== collectionIds.length) return false;

  return db.transaction(async (tx) => {
    const [product] = await tx
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.id, productId), eq(products.storeId, storeId)))
      .for("update");
    if (!product) return false;

    if (collectionIds.length > 0) {
      const [owned] = await tx
        .select({ count: count() })
        .from(collections)
        .where(
          and(
            eq(collections.storeId, storeId),
            inArray(collections.id, collectionIds),
          ),
        );
      if (owned?.count !== collectionIds.length) return false;
    }

    await tx
      .delete(productCollections)
      .where(
        and(
          eq(productCollections.productId, productId),
          eq(productCollections.storeId, storeId),
          collectionIds.length > 0
            ? notInArray(productCollections.collectionId, collectionIds)
            : undefined,
        ),
      );

    const existing = new Set(
      (
        await tx
          .select({ collectionId: productCollections.collectionId })
          .from(productCollections)
          .where(eq(productCollections.productId, productId))
      ).map((row) => row.collectionId),
    );
    for (const collectionId of collectionIds) {
      if (existing.has(collectionId)) continue;
      const [last] = await tx
        .select({ position: max(productCollections.position) })
        .from(productCollections)
        .where(eq(productCollections.collectionId, collectionId));
      await tx.insert(productCollections).values({
        collectionId,
        productId,
        storeId,
        position: (last?.position ?? -1) + 1,
      });
    }
    return true;
  });
}
