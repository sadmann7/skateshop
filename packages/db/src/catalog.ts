import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  max,
  notInArray,
  sql,
} from "drizzle-orm";
import { alias, type PgSelect } from "drizzle-orm/pg-core";

import type { Database } from "./index.ts";

import {
  orderItems,
  type Product,
  productImages,
  products,
  productTranslations,
  variants,
} from "./schema/index.ts";
import {
  clampTablePage,
  escapeLike,
  getKnownSorting,
  getTablePaging,
  type TablePageInput,
} from "./table-query.ts";

export interface ProductVariantInput {
  id?: string;
  name: string;
  sku: string | null;
  price: number;
  inventory: number;
  /** The stock the editor loaded, so a save adds the change to the current stock instead of overwriting what checkout holds. */
  loadedInventory?: number;
}

export interface ProductInput {
  status: Product["status"];
  locale: string;
  name: string;
  description: string | null;
  slug: string;
  variants: ProductVariantInput[];
}

export type SaveProductResult =
  | {
      productId: string;
      variants: { id: string; inventory: number }[];
      error?: undefined;
    }
  | {
      productId?: undefined;
      variants?: undefined;
      error:
        | "not-found"
        | "slug-taken"
        | "sku-taken"
        | "variant-ordered"
        | "stock-changed";
    };

type SaveProductErrorCode = Exclude<SaveProductResult["error"], undefined>;

function saveProductError(code: SaveProductErrorCode) {
  return Object.assign(new Error(code), { saveProductCode: code });
}

function getSaveProductCode(error: unknown) {
  if (error instanceof Error && "saveProductCode" in error) {
    return error.saveProductCode as SaveProductErrorCode;
  }
  return null;
}

function getConstraintError(error: unknown) {
  for (let current = error; current instanceof Error;) {
    const { code, constraint } = current as Error & {
      code?: string;
      constraint?: string;
    };
    if (
      (code === "23505" || code === "23P01") &&
      constraint?.startsWith("product_translations")
    ) {
      return "slug-taken" as const;
    }
    if (code === "23505" && constraint?.startsWith("variants")) {
      return "sku-taken" as const;
    }
    if (code === "23503" && constraint === "order_items_variant_fk") {
      return "variant-ordered" as const;
    }
    current = current.cause;
  }
  return null;
}

export const ownerProductSortIds = [
  "name",
  "status",
  "price",
  "inventory",
  "updatedAt",
] as const;

export type OwnerProductSortId = (typeof ownerProductSortIds)[number];

export interface ListOwnerProductsOptions extends TablePageInput<OwnerProductSortId> {
  locale: string;
  name?: string;
  statuses?: Product["status"][];
}

/** Lists one page of a store's products, named in the given locale, with search, status filter and sorting done in the database. */
export async function listOwnerProducts(
  db: Database,
  storeId: string,
  options: ListOwnerProductsOptions,
) {
  const paging = getTablePaging(options, 10);
  const localized = alias(productTranslations, "localized_translation");
  const fallback = db
    .selectDistinctOn([productTranslations.productId], {
      productId: productTranslations.productId,
      name: productTranslations.name,
      slug: productTranslations.slug,
    })
    .from(productTranslations)
    .where(eq(productTranslations.storeId, storeId))
    .orderBy(productTranslations.productId, asc(productTranslations.locale))
    .as("fallback_translation");
  const stats = db
    .select({
      productId: variants.productId,
      variantCount: sql<number>`count(*)::int`.as("variant_count"),
      minPrice: sql<number>`min(${variants.price})`.as("min_price"),
      maxPrice: sql<number>`max(${variants.price})`.as("max_price"),
      inventory: sql<number>`sum(${variants.inventory})::int`.as("inventory"),
    })
    .from(variants)
    .where(eq(variants.storeId, storeId))
    .groupBy(variants.productId)
    .as("variant_stats");

  const name = sql<
    string | null
  >`coalesce(${localized.name}, ${fallback.name})`;
  const inventory = sql<number>`coalesce(${stats.inventory}, 0)`;

  const filters = [eq(products.storeId, storeId)];
  if (options.statuses && options.statuses.length > 0) {
    filters.push(inArray(products.status, options.statuses));
  }
  const search = options.name?.trim() ?? "";
  if (search) {
    filters.push(sql`${name} ilike ${`%${escapeLike(search)}%`} escape '\\'`);
  }
  const where = and(...filters);

  function withJoins<TQuery extends PgSelect>(query: TQuery) {
    return query
      .leftJoin(
        localized,
        and(
          eq(localized.productId, products.id),
          eq(localized.locale, options.locale),
        ),
      )
      .leftJoin(fallback, eq(fallback.productId, products.id))
      .leftJoin(stats, eq(stats.productId, products.id));
  }

  const sortColumns = {
    name: sql`lower(${name})`,
    status: products.status,
    price: stats.minPrice,
    inventory,
    updatedAt: products.updatedAt,
  } satisfies Record<OwnerProductSortId, unknown>;
  const sorting = getKnownSorting(options.sorting, ownerProductSortIds);
  const orderBy = [
    ...(sorting.length > 0
      ? sorting.map((item) =>
          item.desc
            ? sql`${sortColumns[item.id]} desc nulls last`
            : sql`${sortColumns[item.id]} asc nulls last`,
        )
      : [desc(products.updatedAt)]),
    asc(products.id),
  ];

  const [[totalRow], statusRows] = await Promise.all([
    withJoins(db.select({ count: count() }).from(products).$dynamic()).where(
      where,
    ),
    db
      .select({ status: products.status, count: count() })
      .from(products)
      .where(eq(products.storeId, storeId))
      .groupBy(products.status),
  ]);

  const total = totalRow?.count ?? 0;
  const page = clampTablePage(paging.page, paging.perPage, total);
  const rows =
    total === 0
      ? []
      : await withJoins(
          db
            .select({
              id: products.id,
              status: products.status,
              name,
              slug: sql<
                string | null
              >`coalesce(${localized.slug}, ${fallback.slug})`,
              variantCount: sql<number>`coalesce(${stats.variantCount}, 0)`,
              minPrice: stats.minPrice,
              maxPrice: stats.maxPrice,
              inventory,
              updatedAt: products.updatedAt,
            })
            .from(products)
            .$dynamic(),
        )
          .where(where)
          .orderBy(...orderBy)
          .limit(paging.perPage)
          .offset((page - 1) * paging.perPage);

  const statusCounts: Record<Product["status"], number> = {
    draft: 0,
    active: 0,
    archived: 0,
  };
  for (const row of statusRows) statusCounts[row.status] = row.count;

  return {
    products: rows,
    total,
    page,
    perPage: paging.perPage,
    pageCount: Math.ceil(total / paging.perPage),
    statusCounts,
  };
}

/** Loads one product of a store with its translation in the given locale and its variants. */
export async function getOwnerProduct(
  db: Database,
  storeId: string,
  productId: string,
  locale: string,
) {
  const product = await db.query.products.findFirst({
    columns: { id: true, status: true },
    where: and(eq(products.id, productId), eq(products.storeId, storeId)),
    with: {
      translations: {
        columns: { name: true, description: true, slug: true },
        where: eq(productTranslations.locale, locale),
      },
      variants: {
        columns: {
          id: true,
          name: true,
          sku: true,
          price: true,
          inventory: true,
        },
        orderBy: [asc(variants.position)],
      },
      images: {
        columns: { id: true, url: true, alt: true, width: true, height: true },
        orderBy: [asc(productImages.position), asc(productImages.createdAt)],
      },
    },
  });
  if (!product) return undefined;

  const orderedIds = new Set(
    product.variants.length === 0
      ? []
      : (
          await db
            .selectDistinct({ variantId: orderItems.variantId })
            .from(orderItems)
            .where(
              and(
                eq(orderItems.storeId, storeId),
                inArray(
                  orderItems.variantId,
                  product.variants.map((variant) => variant.id),
                ),
              ),
            )
        ).map((row) => row.variantId),
  );

  const translation = product.translations[0];
  return {
    id: product.id,
    status: product.status,
    name: translation?.name ?? "",
    description: translation?.description ?? null,
    slug: translation?.slug ?? "",
    variants: product.variants.map((variant) => ({
      ...variant,
      isOrdered: orderedIds.has(variant.id),
    })),
    images: product.images,
  };
}

export type OwnerProduct = NonNullable<
  Awaited<ReturnType<typeof getOwnerProduct>>
>;

/** Creates a product, or updates the one with the given ID, with its translation in one locale and its full list of variants. */
export async function saveProduct(
  db: Database,
  storeId: string,
  productId: string | null,
  input: ProductInput,
): Promise<SaveProductResult> {
  try {
    return await db.transaction(async (tx) => {
      let savedId = productId;
      if (savedId) {
        const [updated] = await tx
          .update(products)
          .set({ status: input.status })
          .where(and(eq(products.id, savedId), eq(products.storeId, storeId)))
          .returning({ id: products.id });
        if (!updated) throw saveProductError("not-found");
      } else {
        const [created] = await tx
          .insert(products)
          .values({ storeId, status: input.status })
          .returning({ id: products.id });
        if (!created) throw saveProductError("not-found");
        savedId = created.id;
      }

      const translation = {
        name: input.name,
        description: input.description,
        slug: input.slug,
      };
      await tx
        .insert(productTranslations)
        .values({
          productId: savedId,
          storeId,
          locale: input.locale,
          ...translation,
        })
        .onConflictDoUpdate({
          target: [productTranslations.productId, productTranslations.locale],
          set: translation,
        });

      const keptIds = input.variants.flatMap((variant) =>
        variant.id ? [variant.id] : [],
      );
      const removed = await tx
        .select({ id: variants.id })
        .from(variants)
        .where(
          and(
            eq(variants.productId, savedId),
            eq(variants.storeId, storeId),
            keptIds.length > 0 ? notInArray(variants.id, keptIds) : undefined,
          ),
        );
      if (removed.length > 0) {
        const removedIds = removed.map((variant) => variant.id);
        const [ordered] = await tx
          .select({ variantId: orderItems.variantId })
          .from(orderItems)
          .where(
            and(
              eq(orderItems.storeId, storeId),
              inArray(orderItems.variantId, removedIds),
            ),
          )
          .limit(1);
        if (ordered) throw saveProductError("variant-ordered");
        await tx
          .delete(variants)
          .where(
            and(
              eq(variants.storeId, storeId),
              inArray(variants.id, removedIds),
            ),
          );
      }

      const savedVariants: { id: string; inventory: number }[] = [];
      for (const [position, variant] of input.variants.entries()) {
        const values = {
          name: variant.name,
          sku: variant.sku,
          price: variant.price,
          position,
        };
        if (variant.id) {
          const change =
            variant.loadedInventory === undefined
              ? null
              : variant.inventory - variant.loadedInventory;
          const [updated] = await tx
            .update(variants)
            .set({
              ...values,
              inventory:
                change === null
                  ? variant.inventory
                  : sql`${variants.inventory} + ${change}`,
            })
            .where(
              and(
                eq(variants.id, variant.id),
                eq(variants.productId, savedId),
                eq(variants.storeId, storeId),
                change !== null && change < 0
                  ? gte(variants.inventory, -change)
                  : undefined,
              ),
            )
            .returning({ id: variants.id, inventory: variants.inventory });
          if (!updated) {
            const [existing] = await tx
              .select({ id: variants.id })
              .from(variants)
              .where(
                and(
                  eq(variants.id, variant.id),
                  eq(variants.productId, savedId),
                  eq(variants.storeId, storeId),
                ),
              );
            throw saveProductError(existing ? "stock-changed" : "not-found");
          }
          savedVariants.push(updated);
        } else {
          const [created] = await tx
            .insert(variants)
            .values({
              ...values,
              inventory: variant.inventory,
              productId: savedId,
              storeId,
            })
            .returning({ id: variants.id, inventory: variants.inventory });
          if (created) savedVariants.push(created);
        }
      }

      return { productId: savedId, variants: savedVariants };
    });
  } catch (error) {
    const code = getSaveProductCode(error) ?? getConstraintError(error);
    if (code) return { error: code };
    throw error;
  }
}

/** Archives a product so the store stops showing it, or brings an archived one back as a draft. */
export async function setProductArchived(
  db: Database,
  storeId: string,
  productId: string,
  isArchived: boolean,
) {
  const [updated] = await db
    .update(products)
    .set({ status: isArchived ? "archived" : "draft" })
    .where(and(eq(products.id, productId), eq(products.storeId, storeId)))
    .returning({ id: products.id });
  return Boolean(updated);
}

export const maxProductImages = 10;

/** Counts the images of a product in a store, or returns null when the store has no such product. */
export async function countProductImages(
  db: Database,
  storeId: string,
  productId: string,
) {
  const [row] = await db
    .select({ images: count(productImages.id) })
    .from(products)
    .leftJoin(
      productImages,
      and(
        eq(productImages.productId, products.id),
        eq(productImages.storeId, products.storeId),
      ),
    )
    .where(and(eq(products.id, productId), eq(products.storeId, storeId)))
    .groupBy(products.id);
  return row ? row.images : null;
}

export interface ProductImageInput {
  key: string;
  url: string;
  width: number | null;
  height: number | null;
}

/** Adds an uploaded image after a product's other images, unless the product is missing or already has the most images allowed. */
export async function addProductImage(
  db: Database,
  storeId: string,
  productId: string,
  image: ProductImageInput,
) {
  return db.transaction(async (tx) => {
    const [product] = await tx
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.id, productId), eq(products.storeId, storeId)))
      .for("update");
    if (!product) return { error: "not-found" as const };

    const [current] = await tx
      .select({
        images: count(productImages.id),
        lastPosition: max(productImages.position),
      })
      .from(productImages)
      .where(
        and(
          eq(productImages.productId, productId),
          eq(productImages.storeId, storeId),
        ),
      );
    if ((current?.images ?? 0) >= maxProductImages) {
      return { error: "too-many" as const };
    }

    const [created] = await tx
      .insert(productImages)
      .values({
        ...image,
        productId,
        storeId,
        position: (current?.lastPosition ?? -1) + 1,
      })
      .returning({ id: productImages.id });
    if (!created) return { error: "not-found" as const };
    return { id: created.id };
  });
}

/** Saves the alt text of a product image, or clears it when empty. */
export async function setProductImageAlt(
  db: Database,
  storeId: string,
  productId: string,
  imageId: string,
  alt: string,
) {
  const [updated] = await db
    .update(productImages)
    .set({ alt: alt || null })
    .where(
      and(
        eq(productImages.id, imageId),
        eq(productImages.productId, productId),
        eq(productImages.storeId, storeId),
      ),
    )
    .returning({ id: productImages.id });
  return Boolean(updated);
}

/** Puts a product's images in the given order, which has to list each of its images once. */
export async function reorderProductImages(
  db: Database,
  storeId: string,
  productId: string,
  imageIds: string[],
) {
  return db.transaction(async (tx) => {
    const [product] = await tx
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.id, productId), eq(products.storeId, storeId)))
      .for("update");
    if (!product) return false;

    const current = await tx
      .select({ id: productImages.id })
      .from(productImages)
      .where(
        and(
          eq(productImages.productId, productId),
          eq(productImages.storeId, storeId),
        ),
      );
    const currentIds = new Set(current.map((image) => image.id));
    if (
      imageIds.length !== currentIds.size ||
      new Set(imageIds).size !== imageIds.length ||
      imageIds.some((id) => !currentIds.has(id))
    ) {
      return false;
    }

    for (const [position, id] of imageIds.entries()) {
      await tx
        .update(productImages)
        .set({ position })
        .where(
          and(eq(productImages.id, id), eq(productImages.storeId, storeId)),
        );
    }
    return true;
  });
}

/** Moves the given images of a product after its other images, in the given order, skipping any that are gone. */
export async function placeProductImagesLast(
  db: Database,
  storeId: string,
  productId: string,
  imageIds: string[],
) {
  return db.transaction(async (tx) => {
    const [product] = await tx
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.id, productId), eq(products.storeId, storeId)))
      .for("update");
    if (!product) return false;

    const current = await tx
      .select({ id: productImages.id })
      .from(productImages)
      .where(
        and(
          eq(productImages.productId, productId),
          eq(productImages.storeId, storeId),
        ),
      )
      .orderBy(asc(productImages.position), asc(productImages.createdAt));
    const currentIds = new Set(current.map((image) => image.id));
    const last = imageIds.filter((id) => currentIds.has(id));
    const order = [
      ...current.map((image) => image.id).filter((id) => !last.includes(id)),
      ...last,
    ];

    for (const [position, id] of order.entries()) {
      await tx
        .update(productImages)
        .set({ position })
        .where(
          and(eq(productImages.id, id), eq(productImages.storeId, storeId)),
        );
    }
    return true;
  });
}

/** Removes an image from a product and returns its file key, so the caller can delete the file. */
export async function removeProductImage(
  db: Database,
  storeId: string,
  productId: string,
  imageId: string,
) {
  const [removed] = await db
    .delete(productImages)
    .where(
      and(
        eq(productImages.id, imageId),
        eq(productImages.productId, productId),
        eq(productImages.storeId, storeId),
      ),
    )
    .returning({ key: productImages.key });
  return removed?.key ?? null;
}
