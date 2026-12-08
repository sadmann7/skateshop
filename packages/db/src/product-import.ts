import { and, eq, inArray } from "drizzle-orm";

import type { Database } from "./index.ts";

import {
  type ProductInput,
  saveProduct,
  type SaveProductResult,
} from "./catalog.ts";
import {
  productImportItems,
  productTranslations,
  variants,
} from "./schema/index.ts";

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

/** Finds which products of a file, by handle, the store already imported from a file with the same contents, and when. */
export async function getImportedHandles(
  db: Database,
  storeId: string,
  fileHash: string,
) {
  const rows = await db
    .select({
      handle: productImportItems.handle,
      createdAt: productImportItems.createdAt,
    })
    .from(productImportItems)
    .where(
      and(
        eq(productImportItems.storeId, storeId),
        eq(productImportItems.fileHash, fileHash),
      ),
    );
  return new Map(rows.map((row) => [row.handle, row.createdAt]));
}

function importSaveError(result: SaveProductResult) {
  return Object.assign(new Error("import-save"), { importResult: result });
}

/** Saves one product of an imported file and records it under the file's hash in the same transaction, so a file imported again skips the products it already saved. */
export async function saveImportedProduct(
  db: Database,
  storeId: string,
  item: { fileHash: string; handle: string; productId: string | null },
  input: ProductInput,
): Promise<SaveProductResult | { error: "already-imported" }> {
  try {
    return await db.transaction(async (tx) => {
      const [recorded] = await tx
        .insert(productImportItems)
        .values({ storeId, fileHash: item.fileHash, handle: item.handle })
        .onConflictDoNothing()
        .returning({ handle: productImportItems.handle });
      if (!recorded) return { error: "already-imported" as const };

      const saved = await saveProduct(tx, storeId, item.productId, input);
      if (saved.error) throw importSaveError(saved);
      return saved;
    });
  } catch (error) {
    if (error instanceof Error && "importResult" in error) {
      return (error as ReturnType<typeof importSaveError>).importResult;
    }
    throw error;
  }
}
