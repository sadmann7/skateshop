import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  max,
  ne,
  notInArray,
  sql,
} from "drizzle-orm";
import { alias, type PgSelect } from "drizzle-orm/pg-core";

import type { Database } from "./index.ts";

import {
  orderItems,
  type Product,
  productImages,
  productOptions,
  productOptionTranslations,
  productOptionValues,
  productOptionValueTranslations,
  products,
  productTranslations,
  variantOptionValues,
  variants,
  variantTranslations,
} from "./schema/index.ts";
import {
  clampTablePage,
  escapeLike,
  getKnownSorting,
  getTablePaging,
  type TablePageInput,
} from "./table-query.ts";
import { queueWebhookEvent } from "./webhooks.ts";

export interface ProductVariantInput {
  id?: string;
  name: string;
  sku: string | null;
  price: number;
  inventory: number;
  /** The stock the editor loaded, so a save adds the change to the current stock instead of overwriting what checkout holds. */
  loadedInventory?: number;
  /** The position of the variant's value in each of the product's options, in option order, when the product has options. */
  optionValues?: number[];
}

export interface ProductOptionInput {
  id?: string;
  name: string;
  values: { id?: string; value: string }[];
}

export interface ProductTranslationInput {
  locale: string;
  /** The product's name in this locale, or empty to remove the translation so the store falls back to the default locale. */
  name: string;
  description: string | null;
  slug: string;
  /** The title search results and link previews show in this locale, null to use the name, or left out to keep the current one. */
  seoTitle?: string | null;
  /** The summary search results and link previews show in this locale, null to use the description, or left out to keep the current one. */
  seoDescription?: string | null;
  /** The name of each variant in this locale, in the order of the product's variants, or null to show the default name. Ignored when the product has options, since its variants are named after their values. */
  variantNames: (string | null)[];
  /** The name of each option in this locale, in option order, or null to show the default name. */
  optionNames?: (string | null)[];
  /** Each option's values in this locale, in the same order as the option's values, or null to show the default value. */
  optionValues?: (string | null)[][];
}

export interface ProductInput {
  status: Product["status"];
  locale: string;
  name: string;
  description: string | null;
  slug: string;
  /** The title search results and link previews show, null to use the name, or left out to keep the current one. */
  seoTitle?: string | null;
  /** The summary search results and link previews show, null to use the description, or left out to keep the current one. */
  seoDescription?: string | null;
  variants: ProductVariantInput[];
  /** The product's options, such as size or color, whose values name its variants. */
  options?: ProductOptionInput[];
  /** Translations into the store's other locales, saved with the product. */
  translations?: ProductTranslationInput[];
}

export type SaveProductResult =
  | {
      productId: string;
      variants: { id: string; inventory: number }[];
      /** The saved IDs of each option and its values, in the order they were sent. */
      options: { id: string; valueIds: string[] }[];
      error?: undefined;
    }
  | {
      productId?: undefined;
      variants?: undefined;
      options?: undefined;
      error:
        | "not-found"
        | "slug-taken"
        | "sku-taken"
        | "variant-ordered"
        | "stock-changed";
      /** The locale whose URL another product already uses, when the clash is in a translation. */
      locale?: string;
    };

/** Names a variant after its option values, such as "52mm / 99A". */
export function getVariantOptionName(values: string[]) {
  return values.join(" / ");
}

type SaveProductErrorCode = Exclude<SaveProductResult["error"], undefined>;

function saveProductError(code: SaveProductErrorCode, locale?: string) {
  return Object.assign(new Error(code), {
    saveProductCode: code,
    saveProductLocale: locale,
  });
}

function getSaveProductError(error: unknown) {
  if (error instanceof Error && "saveProductCode" in error) {
    const { saveProductCode, saveProductLocale } = error as ReturnType<
      typeof saveProductError
    >;
    return { error: saveProductCode, locale: saveProductLocale };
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

/** Builds the products list's search, status filter and sorting, for the list and the CSV export. */
export function getOwnerProductsQuery(
  db: Database,
  storeId: string,
  options: Omit<ListOwnerProductsOptions, "page" | "perPage">,
) {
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

  return {
    localized,
    fallback,
    stats,
    name,
    inventory,
    where,
    orderBy,
    withJoins,
  };
}

/** Lists one page of a store's products, named in the given locale, with search, status filter and sorting done in the database. */
export async function listOwnerProducts(
  db: Database,
  storeId: string,
  options: ListOwnerProductsOptions,
) {
  const paging = getTablePaging(options, 10);
  const {
    localized,
    fallback,
    stats,
    name,
    inventory,
    where,
    orderBy,
    withJoins,
  } = getOwnerProductsQuery(db, storeId, options);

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

/** Loads one product of a store with its translation in the given locale, its translations in every other locale, and its variants. */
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
        columns: {
          id: true,
          name: true,
          sku: true,
          price: true,
          inventory: true,
        },
        orderBy: [asc(variants.position)],
        with: {
          translations: {
            columns: { locale: true, name: true },
            orderBy: [asc(variantTranslations.locale)],
          },
          optionValues: { columns: { valueId: true } },
        },
      },
      options: {
        columns: { id: true, name: true },
        orderBy: [asc(productOptions.position)],
        with: {
          translations: {
            columns: { locale: true, name: true },
            orderBy: [asc(productOptionTranslations.locale)],
          },
          values: {
            columns: { id: true, value: true },
            orderBy: [asc(productOptionValues.position)],
            with: {
              translations: {
                columns: { locale: true, value: true },
                orderBy: [asc(productOptionValueTranslations.locale)],
              },
            },
          },
        },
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

  const translation = product.translations.find(
    (item) => item.locale === locale,
  );
  return {
    id: product.id,
    status: product.status,
    name: translation?.name ?? "",
    description: translation?.description ?? null,
    slug: translation?.slug ?? "",
    seoTitle: translation?.seoTitle ?? null,
    seoDescription: translation?.seoDescription ?? null,
    translations: product.translations.filter((item) => item.locale !== locale),
    variants: product.variants.map(({ optionValues, ...variant }) => ({
      ...variant,
      translations: variant.translations.filter(
        (item) => item.locale !== locale,
      ),
      optionValueIds: optionValues.map((item) => item.valueId),
      isOrdered: orderedIds.has(variant.id),
    })),
    options: product.options.map((option) => ({
      ...option,
      translations: option.translations.filter(
        (item) => item.locale !== locale,
      ),
      values: option.values.map((value) => ({
        ...value,
        translations: value.translations.filter(
          (item) => item.locale !== locale,
        ),
      })),
    })),
    images: product.images,
  };
}

export type OwnerProduct = NonNullable<
  Awaited<ReturnType<typeof getOwnerProduct>>
>;

function getSearchFields(input: {
  seoTitle?: string | null;
  seoDescription?: string | null;
}) {
  return {
    ...(input.seoTitle === undefined ? {} : { seoTitle: input.seoTitle }),
    ...(input.seoDescription === undefined
      ? {}
      : { seoDescription: input.seoDescription }),
  };
}

/** Creates a product, or updates the one with the given ID, with its translation in one locale, its full list of variants, and any translations into other locales. */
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
        ...getSearchFields(input),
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

      const options = input.options ?? [];
      const savedOptions = await saveOptions(tx, storeId, savedId, options);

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
          name:
            options.length > 0
              ? getVariantOptionName(
                  getVariantValues(options, variant).map(
                    ({ option, index }) => option.values[index]?.value ?? "",
                  ),
                )
              : variant.name,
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

      if (savedVariants.length > 0) {
        await tx.delete(variantOptionValues).where(
          and(
            eq(variantOptionValues.storeId, storeId),
            inArray(
              variantOptionValues.variantId,
              savedVariants.map((variant) => variant.id),
            ),
          ),
        );
      }
      const links = input.variants.flatMap((variant, position) => {
        const savedVariant = savedVariants[position];
        if (!savedVariant || options.length === 0) return [];
        return getVariantValues(options, variant).map(
          ({ index, optionIndex }) => ({
            variantId: savedVariant.id,
            valueId: savedOptions[optionIndex]?.valueIds[index] ?? "",
            storeId,
          }),
        );
      });
      if (links.length > 0) await tx.insert(variantOptionValues).values(links);

      for (const translation of input.translations ?? []) {
        if (translation.locale === input.locale) continue;
        await saveTranslation(
          tx,
          storeId,
          savedId,
          translation,
          savedVariants,
          {
            options,
            savedOptions,
            variants: input.variants,
          },
        );
      }

      await queueWebhookEvent(
        tx,
        storeId,
        productId ? "product.updated" : "product.created",
        { object: "product", id: savedId, status: input.status },
      );
      return {
        productId: savedId,
        variants: savedVariants,
        options: savedOptions,
      };
    });
  } catch (error) {
    const known = getSaveProductError(error);
    if (known) return known.locale ? known : { error: known.error };
    const code = getConstraintError(error);
    if (code) return { error: code };
    throw error;
  }
}

async function saveTranslation(
  tx: Transaction,
  storeId: string,
  productId: string,
  translation: ProductTranslationInput,
  savedVariants: { id: string }[],
  product: {
    options: ProductOptionInput[];
    savedOptions: SavedOption[];
    variants: ProductVariantInput[];
  },
) {
  const { locale } = translation;
  if (translation.name) {
    const [clash] = await tx
      .select({ productId: productTranslations.productId })
      .from(productTranslations)
      .where(
        and(
          eq(productTranslations.storeId, storeId),
          eq(productTranslations.slug, translation.slug),
          ne(productTranslations.productId, productId),
        ),
      )
      .limit(1);
    if (clash) throw saveProductError("slug-taken", locale);

    const values = {
      name: translation.name,
      description: translation.description,
      slug: translation.slug,
      ...getSearchFields(translation),
    };
    await tx
      .insert(productTranslations)
      .values({ productId, storeId, locale, ...values })
      .onConflictDoUpdate({
        target: [productTranslations.productId, productTranslations.locale],
        set: values,
      });
  } else {
    await tx
      .delete(productTranslations)
      .where(
        and(
          eq(productTranslations.productId, productId),
          eq(productTranslations.storeId, storeId),
          eq(productTranslations.locale, locale),
        ),
      );
  }

  const variantNames =
    product.options.length > 0
      ? product.variants.map((variant) =>
          getTranslatedVariantName(product.options, variant, translation),
        )
      : translation.variantNames;
  await saveOptionTranslations(tx, storeId, translation, product.savedOptions);

  const named = savedVariants.flatMap((variant, index) => {
    const name = variantNames[index];
    return name ? [{ variantId: variant.id, storeId, locale, name }] : [];
  });
  const unnamedIds = savedVariants
    .filter((_, index) => !variantNames[index])
    .map((variant) => variant.id);
  if (unnamedIds.length > 0) {
    await tx
      .delete(variantTranslations)
      .where(
        and(
          eq(variantTranslations.storeId, storeId),
          eq(variantTranslations.locale, locale),
          inArray(variantTranslations.variantId, unnamedIds),
        ),
      );
  }
  if (named.length > 0) {
    await tx
      .insert(variantTranslations)
      .values(named)
      .onConflictDoUpdate({
        target: [variantTranslations.variantId, variantTranslations.locale],
        set: { name: sql`excluded.name` },
      });
  }
}

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

interface SavedOption {
  id: string;
  valueIds: string[];
}

function getVariantValues(
  options: ProductOptionInput[],
  variant: ProductVariantInput,
) {
  return options.map((option, optionIndex) => {
    const index = variant.optionValues?.[optionIndex] ?? -1;
    if (!option.values[index]) throw saveProductError("not-found");
    return { option, optionIndex, index };
  });
}

function getTranslatedVariantName(
  options: ProductOptionInput[],
  variant: ProductVariantInput,
  translation: ProductTranslationInput,
) {
  const values = getVariantValues(options, variant).map(
    ({ option, optionIndex, index }) => ({
      translated: translation.optionValues?.[optionIndex]?.[index] ?? null,
      fallback: option.values[index]?.value ?? "",
    }),
  );
  if (values.every((value) => !value.translated)) return null;
  return getVariantOptionName(
    values.map((value) => value.translated || value.fallback),
  );
}

async function saveOptions(
  tx: Transaction,
  storeId: string,
  productId: string,
  options: ProductOptionInput[],
) {
  const keptIds = options.flatMap((option) => (option.id ? [option.id] : []));
  await tx
    .delete(productOptions)
    .where(
      and(
        eq(productOptions.productId, productId),
        eq(productOptions.storeId, storeId),
        keptIds.length > 0 ? notInArray(productOptions.id, keptIds) : undefined,
      ),
    );

  const saved: SavedOption[] = [];
  for (const [position, option] of options.entries()) {
    const values = { name: option.name, position };
    const [row] = option.id
      ? await tx
          .update(productOptions)
          .set(values)
          .where(
            and(
              eq(productOptions.id, option.id),
              eq(productOptions.productId, productId),
              eq(productOptions.storeId, storeId),
            ),
          )
          .returning({ id: productOptions.id })
      : await tx
          .insert(productOptions)
          .values({ ...values, productId, storeId })
          .returning({ id: productOptions.id });
    if (!row) throw saveProductError("not-found");

    const keptValueIds = option.values.flatMap((value) =>
      value.id ? [value.id] : [],
    );
    await tx
      .delete(productOptionValues)
      .where(
        and(
          eq(productOptionValues.optionId, row.id),
          eq(productOptionValues.storeId, storeId),
          keptValueIds.length > 0
            ? notInArray(productOptionValues.id, keptValueIds)
            : undefined,
        ),
      );

    const valueIds: string[] = [];
    for (const [valuePosition, value] of option.values.entries()) {
      const valueRow = { value: value.value, position: valuePosition };
      const [savedValue] = value.id
        ? await tx
            .update(productOptionValues)
            .set(valueRow)
            .where(
              and(
                eq(productOptionValues.id, value.id),
                eq(productOptionValues.optionId, row.id),
                eq(productOptionValues.storeId, storeId),
              ),
            )
            .returning({ id: productOptionValues.id })
        : await tx
            .insert(productOptionValues)
            .values({ ...valueRow, optionId: row.id, storeId })
            .returning({ id: productOptionValues.id });
      if (!savedValue) throw saveProductError("not-found");
      valueIds.push(savedValue.id);
    }
    saved.push({ id: row.id, valueIds });
  }
  return saved;
}

async function saveOptionTranslations(
  tx: Transaction,
  storeId: string,
  translation: ProductTranslationInput,
  savedOptions: SavedOption[],
) {
  const { locale } = translation;
  const optionNames = savedOptions.map((option, index) => ({
    optionId: option.id,
    name: translation.optionNames?.[index] ?? null,
  }));
  const valueNames = savedOptions.flatMap((option, optionIndex) =>
    option.valueIds.map((valueId, index) => ({
      valueId,
      value: translation.optionValues?.[optionIndex]?.[index] ?? null,
    })),
  );

  const unnamedOptionIds = optionNames
    .filter((item) => !item.name)
    .map((item) => item.optionId);
  if (unnamedOptionIds.length > 0) {
    await tx
      .delete(productOptionTranslations)
      .where(
        and(
          eq(productOptionTranslations.storeId, storeId),
          eq(productOptionTranslations.locale, locale),
          inArray(productOptionTranslations.optionId, unnamedOptionIds),
        ),
      );
  }
  const namedOptions = optionNames.flatMap(({ optionId, name }) =>
    name ? [{ optionId, storeId, locale, name }] : [],
  );
  if (namedOptions.length > 0) {
    await tx
      .insert(productOptionTranslations)
      .values(namedOptions)
      .onConflictDoUpdate({
        target: [
          productOptionTranslations.optionId,
          productOptionTranslations.locale,
        ],
        set: { name: sql`excluded.name` },
      });
  }

  const unnamedValueIds = valueNames
    .filter((item) => !item.value)
    .map((item) => item.valueId);
  if (unnamedValueIds.length > 0) {
    await tx
      .delete(productOptionValueTranslations)
      .where(
        and(
          eq(productOptionValueTranslations.storeId, storeId),
          eq(productOptionValueTranslations.locale, locale),
          inArray(productOptionValueTranslations.valueId, unnamedValueIds),
        ),
      );
  }
  const namedValues = valueNames.flatMap(({ valueId, value }) =>
    value ? [{ valueId, storeId, locale, value }] : [],
  );
  if (namedValues.length > 0) {
    await tx
      .insert(productOptionValueTranslations)
      .values(namedValues)
      .onConflictDoUpdate({
        target: [
          productOptionValueTranslations.valueId,
          productOptionValueTranslations.locale,
        ],
        set: { value: sql`excluded.value` },
      });
  }
}

/** Archives a product so the store stops showing it, or brings an archived one back as a draft. */
export async function setProductArchived(
  db: Database,
  storeId: string,
  productId: string,
  isArchived: boolean,
) {
  return db.transaction(async (tx) => {
    const [updated] = await tx
      .update(products)
      .set({ status: isArchived ? "archived" : "draft" })
      .where(and(eq(products.id, productId), eq(products.storeId, storeId)))
      .returning({ id: products.id, status: products.status });
    if (!updated) return false;
    await queueWebhookEvent(tx, storeId, "product.updated", {
      object: "product",
      ...updated,
    });
    return true;
  });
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
