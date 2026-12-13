import {
  and,
  asc,
  desc,
  eq,
  exists,
  or,
  sql,
  type SQLWrapper,
} from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import type { Database } from "./index.ts";

import { searchStoreCustomers } from "./customers.ts";
import {
  orders,
  productImages,
  products,
  productTranslations,
  variants,
} from "./schema/index.ts";
import { escapeLike } from "./table-query.ts";

export interface SearchOwnerStoreOptions {
  query: string;
  locale: string;
  limit?: number;
}

const orderNumberPattern = /^[0-9a-f-]+$/i;

const accented = "ÀÁÂÃÄÅàáâãäåÈÉÊËèéêëÌÍÎÏìíîïÒÓÔÕÖØòóôõöøÙÚÛÜùúûüÑñÇçÝýÿŸ";
const unaccented = "AAAAAAaaaaaaEEEEeeeeIIIIiiiiOOOOOOooooooUUUUuuuuNnCcYyyY";
const unaccentedByChar = new Map(
  Array.from(accented).map((char, index) => [char, unaccented[index]!]),
);

// translate() needs no database extension, unlike unaccent. Postgres lowercases both sides, since its lower() differs from JS for letters such as İ.
function foldColumn(value: SQLWrapper) {
  return sql`lower(translate(normalize(${value}, NFC), ${accented}, ${unaccented}))`;
}

function foldPattern(pattern: string) {
  return sql`lower(${pattern})`;
}

function foldText(value: string) {
  return Array.from(value.normalize("NFC"))
    .map((char) => unaccentedByChar.get(char) ?? char)
    .join("");
}

/** Finds a store's products by name in any of its languages or by SKU, ignoring accents and case, orders by number or buyer email, and customers by name or email. */
export async function searchOwnerStore(
  db: Database,
  storeId: string,
  options: SearchOwnerStoreOptions,
) {
  const search = options.query.trim();
  const limit = options.limit ?? 20;
  if (!search) return { products: [], orders: [], customers: [] };

  const [productRows, orderRows, customers] = await Promise.all([
    searchProducts(db, storeId, search, options.locale, limit),
    searchOrders(db, storeId, search, limit),
    searchStoreCustomers(db, storeId, search, limit),
  ]);
  return { products: productRows, orders: orderRows, customers };
}

async function searchProducts(
  db: Database,
  storeId: string,
  search: string,
  locale: string,
  limit: number,
) {
  const folded = escapeLike(foldText(search));
  const pattern = `%${folded}%`;
  const prefix = `${folded}%`;
  const skuPattern = `%${escapeLike(search)}%`;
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
  const matchedSku = db
    .select({ sku: variants.sku })
    .from(variants)
    .where(
      and(
        eq(variants.storeId, storeId),
        eq(variants.productId, products.id),
        sql`${variants.sku} ilike ${skuPattern} escape '\\'`,
      ),
    )
    .orderBy(asc(variants.position), asc(variants.id))
    .limit(1);

  return db
    .select({
      id: products.id,
      status: products.status,
      name,
      imageUrl: cover.url,
      matchedSku: sql<string | null>`(${matchedSku})`,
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
        or(
          exists(
            db
              .select({ productId: matching.productId })
              .from(matching)
              .where(
                and(
                  eq(matching.storeId, storeId),
                  eq(matching.productId, products.id),
                  sql`${foldColumn(matching.name)} like ${foldPattern(pattern)} escape '\\'`,
                ),
              ),
          ),
          exists(matchedSku),
        ),
      ),
    )
    .orderBy(
      sql`(${foldColumn(name)} like ${foldPattern(prefix)} escape '\\') desc`,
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
