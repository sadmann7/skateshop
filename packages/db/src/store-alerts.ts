import { and, asc, eq, isNull, lt } from "drizzle-orm";

import type { Database } from "./index.ts";

import { orderItems, stores, variants } from "./schema/index.ts";

export const maxLowStockThreshold = 10_000;

export interface StoreEmailAlerts {
  hasAbandonedCartReminders: boolean;
  lowStockThreshold: number | null;
}

/** Saves whether a store reminds buyers about abandoned carts and the stock level that emails its owner, for an owner's active store. */
export async function updateStoreEmailAlerts(
  db: Database,
  storeId: string,
  ownerId: string,
  alerts: StoreEmailAlerts,
) {
  const [updated] = await db
    .update(stores)
    .set(alerts)
    .where(
      and(
        eq(stores.id, storeId),
        eq(stores.ownerId, ownerId),
        isNull(stores.archivedAt),
      ),
    )
    .returning({ id: stores.id });
  return Boolean(updated);
}

/** Lists the variants in an order whose stock is now under the store's low-stock level, with what's left. */
export async function listLowStockItems(
  db: Database,
  storeId: string,
  orderId: string,
) {
  return db
    .selectDistinctOn([variants.id], {
      variantId: variants.id,
      productName: orderItems.productName,
      variantName: orderItems.variantName,
      inventory: variants.inventory,
      threshold: stores.lowStockThreshold,
    })
    .from(orderItems)
    .innerJoin(
      variants,
      and(
        eq(variants.id, orderItems.variantId),
        eq(variants.storeId, orderItems.storeId),
      ),
    )
    .innerJoin(stores, eq(stores.id, orderItems.storeId))
    .where(
      and(
        eq(orderItems.orderId, orderId),
        eq(orderItems.storeId, storeId),
        lt(variants.inventory, stores.lowStockThreshold),
      ),
    )
    .orderBy(asc(variants.id));
}
