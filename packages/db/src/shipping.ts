import { and, asc, count, eq, sql } from "drizzle-orm";

import type { Database } from "./index.ts";

import {
  type ShippingRateKind,
  shippingRates,
  shippingRateTranslations,
  stores,
} from "./schema/index.ts";

export const maxShippingRates = 5;

type Transaction = Parameters<Parameters<Database["transaction"]>[0]>[0];

export interface ShippingRateInput {
  name: string;
  amount: number;
  kind?: ShippingRateKind;
  /** Names in the store's other languages, by locale; a missing or empty one falls back to `name`. */
  translations?: Record<string, string>;
}

/** Lists a store's shipping rates, delivery before pickup and cheapest first within each, named in `locale` when a translation exists. */
export async function listShippingRates(
  db: Database,
  storeId: string,
  locale?: string,
) {
  return db
    .select({
      id: shippingRates.id,
      name: sql<string>`coalesce(${shippingRateTranslations.name}, ${shippingRates.name})`,
      translationLocale: shippingRateTranslations.locale,
      amount: shippingRates.amount,
      kind: shippingRates.kind,
    })
    .from(shippingRates)
    .leftJoin(
      shippingRateTranslations,
      and(
        eq(shippingRateTranslations.rateId, shippingRates.id),
        eq(shippingRateTranslations.storeId, shippingRates.storeId),
        eq(shippingRateTranslations.locale, locale ?? ""),
      ),
    )
    .where(eq(shippingRates.storeId, storeId))
    .orderBy(
      asc(shippingRates.kind),
      asc(shippingRates.amount),
      asc(shippingRates.createdAt),
    )
    .limit(maxShippingRates);
}

/** Lists the names a store's shipping rates have in its other languages. */
export async function listShippingRateTranslations(
  db: Database,
  storeId: string,
) {
  return db
    .select({
      rateId: shippingRateTranslations.rateId,
      locale: shippingRateTranslations.locale,
      name: shippingRateTranslations.name,
    })
    .from(shippingRateTranslations)
    .where(eq(shippingRateTranslations.storeId, storeId));
}

async function replaceTranslations(
  tx: Transaction,
  storeId: string,
  rateId: string,
  translations: Record<string, string>,
) {
  await tx
    .delete(shippingRateTranslations)
    .where(
      and(
        eq(shippingRateTranslations.rateId, rateId),
        eq(shippingRateTranslations.storeId, storeId),
      ),
    );
  const rows = Object.entries(translations)
    .map(([locale, name]) => ({ rateId, storeId, locale, name: name.trim() }))
    .filter((row) => row.name);
  if (rows.length > 0) await tx.insert(shippingRateTranslations).values(rows);
}

/** Adds a shipping rate to a store, unless it already has as many as Stripe Checkout can offer. */
export async function addShippingRate(
  db: Database,
  storeId: string,
  { translations, ...rate }: ShippingRateInput,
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

    const [added] = await tx
      .insert(shippingRates)
      .values({ storeId, ...rate })
      .returning({ id: shippingRates.id });
    if (added && translations) {
      await replaceTranslations(tx, storeId, added.id, translations);
    }
    return true;
  });
}

/** Renames, reprices or changes the kind of one of a store's shipping rates. */
export async function updateShippingRate(
  db: Database,
  storeId: string,
  rateId: string,
  { translations, ...rate }: ShippingRateInput,
) {
  return db.transaction(async (tx) => {
    const updated = await tx
      .update(shippingRates)
      .set(rate)
      .where(
        and(eq(shippingRates.id, rateId), eq(shippingRates.storeId, storeId)),
      )
      .returning({ id: shippingRates.id });
    if (updated.length === 0) return false;
    if (translations) {
      await replaceTranslations(tx, storeId, rateId, translations);
    }
    return true;
  });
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
