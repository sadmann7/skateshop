import { and, asc, eq, gte, inArray, ne, sql } from "drizzle-orm";
import { alias } from "drizzle-orm/pg-core";

import type { Database } from "./index.ts";

import { listOwnerCollections } from "./collections.ts";
import {
  productCollections,
  products,
  productTranslations,
  variants,
} from "./schema/index.ts";
import { queueWebhookEvents } from "./webhooks.ts";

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

/** Lists a store's collections in their store order, named in the given locale, with the IDs of the products each holds. */
export async function listInventoryCollections(
  db: Database,
  storeId: string,
  locale: string,
) {
  const [collections, links] = await Promise.all([
    listOwnerCollections(db, storeId, locale),
    db
      .select({
        collectionId: productCollections.collectionId,
        productId: productCollections.productId,
      })
      .from(productCollections)
      .where(eq(productCollections.storeId, storeId)),
  ]);
  return collections.map((collection) => ({
    id: collection.id,
    name: collection.name,
    productIds: links
      .filter((link) => link.collectionId === collection.id)
      .map((link) => link.productId),
  }));
}

export type InventoryCollection = Awaited<
  ReturnType<typeof listInventoryCollections>
>[number];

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
  // Locking variants in ID order, as checkout does, keeps the two from deadlocking.
  const byVariant = [...changes].sort((a, b) =>
    a.variantId < b.variantId ? -1 : a.variantId > b.variantId ? 1 : 0,
  );
  const results = await db.transaction(async (tx) => {
    const saved = new Map<InventoryChange, InventoryChangeResult>();
    for (const change of byVariant) {
      saved.set(change, await saveInventoryChange(tx, storeId, change));
    }
    await queueWebhookEvents(
      tx,
      storeId,
      "inventory.updated",
      byVariant.flatMap((change) => {
        const result = saved.get(change);
        if (!result || result.error || !change.inventory) return [];
        const stockChange = change.inventory.value - change.inventory.loaded;
        if (stockChange === 0) return [];
        return [
          {
            object: "variant",
            id: result.variantId,
            inventory: result.inventory,
            change: stockChange,
          },
        ];
      }),
    );
    return saved;
  });
  return changes.flatMap((change) => {
    const result = results.get(change);
    return result ? [result] : [];
  });
}

export type InventoryProductStatus = "active" | "draft";

export interface ProductStatusChange {
  productId: string;
  status: InventoryProductStatus;
}

export type ProductStatusResult =
  | { productId: string; status: InventoryProductStatus; error?: undefined }
  | { productId: string; error: "not-found" };

/** Sets products of a store active or draft, skipping archived ones, and reports the products it couldn't find. */
export async function saveProductStatuses(
  db: Database,
  storeId: string,
  changes: ProductStatusChange[],
): Promise<ProductStatusResult[]> {
  const saved = new Map<string, InventoryProductStatus>();
  if (changes.length === 0) return [];
  // Locking the products in ID order keeps two saves from deadlocking.
  await db
    .select({ id: products.id })
    .from(products)
    .where(
      and(
        eq(products.storeId, storeId),
        inArray(
          products.id,
          changes.map((change) => change.productId),
        ),
      ),
    )
    .orderBy(asc(products.id))
    .for("update");
  for (const status of ["active", "draft"] as const) {
    const productIds = changes
      .filter((change) => change.status === status)
      .map((change) => change.productId);
    if (productIds.length === 0) continue;
    const updated = await db
      .update(products)
      .set({ status })
      .where(
        and(
          eq(products.storeId, storeId),
          inArray(products.id, productIds),
          ne(products.status, "archived"),
        ),
      )
      .returning({ id: products.id });
    for (const product of updated) saved.set(product.id, status);
    await queueWebhookEvents(
      db,
      storeId,
      "product.updated",
      updated.map((product) => ({ object: "product", id: product.id, status })),
    );
  }

  return changes.map(({ productId }) => {
    const status = saved.get(productId);
    return status ? { productId, status } : { productId, error: "not-found" };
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
