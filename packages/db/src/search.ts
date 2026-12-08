import { and, asc, desc, eq, exists, or, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import type { Database } from "./index.ts";

import {
  orders,
  productImages,
  products,
  productTranslations,
} from "./schema/index.ts";
import { escapeLike } from "./table-query.ts";

export interface SearchOwnerStoreOptions {
  query: string;
  locale: string;
  limit?: number;
}

const orderNumberPattern = /^[0-9a-f-]+$/i;

/** Finds a store's products by name in any of its languages, and its orders by number or buyer email, for the dashboard's command menu. */
export async function searchOwnerStore(
  db: Database,
  storeId: string,
  options: SearchOwnerStoreOptions,
) {
  const search = options.query.trim();
  const limit = options.limit ?? 5;
  if (!search) return { products: [], orders: [] };

  const [productRows, orderRows] = await Promise.all([
    searchProducts(db, storeId, search, options.locale, limit),
    searchOrders(db, storeId, search, limit),
  ]);
  return { products: productRows, orders: orderRows };
}

async function searchProducts(
  db: Database,
  storeId: string,
  search: string,
  locale: string,
  limit: number,
) {
  const pattern = `%${escapeLike(search)}%`;
  const prefix = `${escapeLike(search)}%`;
  const localized = alias(productTranslations, "localized_translation");
  const matching = alias(productTranslations, "matching_translation");
  const fallback = db
    .selectDistinctOn([productTranslations.productId], {
      productId: productTranslations.productId,
      name: productTranslations.name,
    })
    .from(productTranslations)
    .where(eq(productTranslations.storeId, storeId))
    .orderBy(productTranslations.productId, asc(productTranslations.locale))
    .as("fallback_translation");
  const cover = db
    .selectDistinctOn([productImages.productId], {
      productId: productImages.productId,
      url: productImages.url,
    })
    .from(productImages)
    .where(eq(productImages.storeId, storeId))
    .orderBy(productImages.productId, asc(productImages.position))
    .as("cover_image");

  const name = sql<string>`coalesce(${localized.name}, ${fallback.name}, '')`;

  return db
    .select({
      id: products.id,
      status: products.status,
      name,
      imageUrl: cover.url,
    })
    .from(products)
    .leftJoin(
      localized,
      and(eq(localized.productId, products.id), eq(localized.locale, locale)),
    )
    .leftJoin(fallback, eq(fallback.productId, products.id))
    .leftJoin(cover, eq(cover.productId, products.id))
    .where(
      and(
        eq(products.storeId, storeId),
        exists(
          db
            .select({ productId: matching.productId })
            .from(matching)
            .where(
              and(
                eq(matching.storeId, storeId),
                eq(matching.productId, products.id),
                sql`${matching.name} ilike ${pattern} escape '\\'`,
              ),
            ),
        ),
      ),
    )
    .orderBy(
      sql`(${name} ilike ${prefix} escape '\\') desc`,
      sql`(${products.status} = 'archived') asc`,
      desc(products.updatedAt),
      asc(products.id),
    )
    .limit(limit);
}

async function searchOrders(
  db: Database,
  storeId: string,
  search: string,
  limit: number,
) {
  const number = search.replace(/^#/, "");
  const matches = [
    sql`coalesce(${orders.email}, '') ilike ${`%${escapeLike(search)}%`} escape '\\'`,
  ];
  if (number && orderNumberPattern.test(number)) {
    matches.push(
      sql`${orders.id}::text ilike ${`${escapeLike(number)}%`} escape '\\'`,
    );
  }

  return db
    .select({
      id: orders.id,
      status: orders.status,
      email: orders.email,
      total: orders.total,
      currency: orders.currency,
    })
    .from(orders)
    .where(and(eq(orders.storeId, storeId), or(...matches)))
    .orderBy(desc(orders.createdAt), desc(orders.id))
    .limit(limit);
}
