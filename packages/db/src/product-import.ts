import { and, eq, inArray } from "drizzle-orm";

import type { Database } from "./index.ts";

import { productTranslations, variants } from "./schema/index.ts";

/** Finds which of a store's products use the given slugs in any locale, and which own the given SKUs. */
export async function findProductImportMatches(
  db: Database,
  storeId: string,
  slugs: string[],
  skus: string[],
) {
  const [slugRows, skuRows] = await Promise.all([
    slugs.length === 0
      ? []
      : db
          .selectDistinct({
            slug: productTranslations.slug,
            productId: productTranslations.productId,
          })
          .from(productTranslations)
          .where(
            and(
              eq(productTranslations.storeId, storeId),
              inArray(productTranslations.slug, slugs),
            ),
          ),
    skus.length === 0
      ? []
      : db
          .select({ sku: variants.sku, productId: variants.productId })
          .from(variants)
          .where(
            and(eq(variants.storeId, storeId), inArray(variants.sku, skus)),
          ),
  ]);

  return {
    bySlug: new Map(slugRows.map((row) => [row.slug, row.productId])),
    bySku: new Map(
      skuRows.flatMap((row) => (row.sku ? [[row.sku, row.productId]] : [])),
    ),
  };
}
