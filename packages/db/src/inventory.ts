import { and, asc, eq, gte, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import type { Database } from "./index.ts";

import { products, productTranslations, variants } from "./schema/index.ts";

/** Lists every variant of a store's products that aren't archived, with each product named in the given locale. */
export async function listInventory(
  db: Database,
  storeId: string,
  locale: string,
) {
  const localized = alias(productTranslations, "localized_translation");
  const fallback = db
    .selectDistinctOn([productTranslations.productId], {
      productId: productTranslations.productId,
      name: productTranslations.name,
    })
    .from(productTranslations)
    .where(eq(productTranslations.storeId, storeId))
    .orderBy(productTranslations.productId, asc(productTranslations.locale))
    .as("fallback_translation");
  const productName = sql<string>`coalesce(${localized.name}, ${fallback.name}, '')`;

  return db
    .select({
      id: variants.id,
      productId: products.id,
      productName,
      productStatus: products.status,
      name: variants.name,
      sku: variants.sku,
      price: variants.price,
      inventory: variants.inventory,
    })
    .from(variants)
    .innerJoin(
      products,
      and(
        eq(products.id, variants.productId),
        eq(products.storeId, variants.storeId),
      ),
    )
    .leftJoin(
      localized,
      and(eq(localized.productId, products.id), eq(localized.locale, locale)),
    )
    .leftJoin(fallback, eq(fallback.productId, products.id))
    .where(and(eq(variants.storeId, storeId), ne(products.status, "archived")))
    .orderBy(
      sql`lower(${productName})`,
      asc(products.id),
      asc(variants.position),
    );
}

export type InventoryItem = Awaited<ReturnType<typeof listInventory>>[number];

export interface InventoryChange {
  variantId: string;
  sku?: string | null;
  price?: number;
  /** The new stock with the stock the editor loaded, so the save adds the difference instead of overwriting what checkout holds. */
  inventory?: { loaded: number; value: number };
}

export type InventoryChangeError = "not-found" | "sku-taken" | "stock-changed";

export type InventoryChangeResult =
  | {
      variantId: string;
      sku: string | null;
      price: number;
      inventory: number;
      error?: undefined;
    }
  | { variantId: string; error: InventoryChangeError };

/** Saves stock, price and SKU changes to many variants of a store in one transaction, keeping the rows that succeed when others fail. */
export async function saveInventory(
  db: Database,
  storeId: string,
  changes: InventoryChange[],
): Promise<InventoryChangeResult[]> {
  return db.transaction(async (tx) => {
    const results: InventoryChangeResult[] = [];
    for (const change of changes) {
      results.push(await saveInventoryChange(tx, storeId, change));
    }
    return results;
  });
}

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

async function saveInventoryChange(
  tx: Transaction,
  storeId: string,
  change: InventoryChange,
): Promise<InventoryChangeResult> {
  const { variantId } = change;
  const stockChange = change.inventory
    ? change.inventory.value - change.inventory.loaded
    : 0;
  const owned = and(eq(variants.id, variantId), eq(variants.storeId, storeId));

  try {
    const [updated] = await tx.transaction(async (savepoint) =>
      savepoint
        .update(variants)
        .set({
          ...(change.sku === undefined ? {} : { sku: change.sku }),
          ...(change.price === undefined ? {} : { price: change.price }),
          inventory: sql`${variants.inventory} + ${stockChange}`,
        })
        .where(
          and(
            owned,
            stockChange < 0 ? gte(variants.inventory, -stockChange) : undefined,
          ),
        )
        .returning({
          sku: variants.sku,
          price: variants.price,
          inventory: variants.inventory,
        }),
    );
    if (updated) return { variantId, ...updated };
  } catch (error) {
    if (getIsSkuTaken(error)) return { variantId, error: "sku-taken" };
    throw error;
  }

  const [existing] = await tx
    .select({ id: variants.id })
    .from(variants)
    .where(owned);
  return { variantId, error: existing ? "stock-changed" : "not-found" };
}

function getIsSkuTaken(error: unknown) {
  for (let current = error; current instanceof Error;) {
    const { code, constraint } = current as Error & {
      code?: string;
      constraint?: string;
    };
    if (code === "23505" && constraint?.startsWith("variants")) return true;
    current = current.cause;
  }
  return false;
}
