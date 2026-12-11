import { and, asc, count, eq } from "drizzle-orm";

import type { Database } from "./index.ts";

import {
  type ShippingRateKind,
  shippingRates,
  stores,
} from "./schema/index.ts";

export const maxShippingRates = 5;

/** Lists a store's shipping rates, delivery before pickup and cheapest first within each. */
export async function listShippingRates(db: Database, storeId: string) {
  return db
    .select({
      id: shippingRates.id,
      name: shippingRates.name,
      amount: shippingRates.amount,
      kind: shippingRates.kind,
    })
    .from(shippingRates)
    .where(eq(shippingRates.storeId, storeId))
    .orderBy(
      asc(shippingRates.kind),
      asc(shippingRates.amount),
      asc(shippingRates.createdAt),
    )
    .limit(maxShippingRates);
}

/** Adds a shipping rate to a store, unless it already has as many as Stripe Checkout can offer. */
export async function addShippingRate(
  db: Database,
  storeId: string,
  rate: { name: string; amount: number; kind?: ShippingRateKind },
) {
  return db.transaction(async (tx) => {
    // Locking the store row serializes concurrent adds, so the cap holds.
    const [store] = await tx
      .select({ id: stores.id })
      .from(stores)
      .where(eq(stores.id, storeId))
      .for("update");
    if (!store) return false;

    const [existing] = await tx
      .select({ count: count() })
      .from(shippingRates)
      .where(eq(shippingRates.storeId, storeId));
    if ((existing?.count ?? 0) >= maxShippingRates) return false;

    await tx.insert(shippingRates).values({ storeId, ...rate });
    return true;
  });
}

/** Renames, reprices or changes the kind of one of a store's shipping rates. */
export async function updateShippingRate(
  db: Database,
  storeId: string,
  rateId: string,
  rate: { name: string; amount: number; kind?: ShippingRateKind },
) {
  const updated = await db
    .update(shippingRates)
    .set(rate)
    .where(
      and(eq(shippingRates.id, rateId), eq(shippingRates.storeId, storeId)),
    )
    .returning({ id: shippingRates.id });
  return updated.length > 0;
}

/** Removes one of a store's shipping rates. */
export async function removeShippingRate(
  db: Database,
  storeId: string,
  rateId: string,
) {
  const removed = await db
    .delete(shippingRates)
    .where(
      and(eq(shippingRates.id, rateId), eq(shippingRates.storeId, storeId)),
    )
    .returning({ id: shippingRates.id });
  return removed.length > 0;
}
