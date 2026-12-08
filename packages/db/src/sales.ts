import { and, eq, gte, inArray, lt, sql } from "drizzle-orm";

import type { Database } from "./index.ts";

import { soldOrderStatuses } from "./sales-window.ts";
import {
  orders,
  productTranslations,
  stores,
  variants,
  variantTranslations,
} from "./schema/index.ts";

export { soldOrderStatuses };

/** When an order happened for every date filter and chart: when it was paid, or else when it was created. */
export const orderDate = sql<Date>`coalesce(${orders.paidAt}, ${orders.createdAt})`;

/** Total minus refunds, summed over the selected orders. */
export const netSalesSum = sql<number>`coalesce(sum(${orders.total} - ${orders.refundedAmount}), 0)::double precision`;

/** Matches a store's sold orders, optionally only those whose order date falls in a window. */
export function soldOrdersOf(storeId: string, start?: Date, end?: Date) {
  return and(
    eq(orders.storeId, storeId),
    inArray(orders.status, [...soldOrderStatuses]),
    start ? gte(orderDate, start) : undefined,
    end ? lt(orderDate, end) : undefined,
  );
}

/** Names the bucket of a sales window each order date falls in, by the bucket start times the window already computed in the owner's time zone. */
export function orderDateBucket(window: {
  edges: { start: Date; key: string | null }[];
}) {
  const thresholds = window.edges.map((edge) => edge.start.getTime() / 1000);
  const keys = window.edges
    .slice(0, -1)
    .map((edge) =>
      edge.key === null ? "null" : `'${edge.key.replace(/[^\d-]/g, "")}'`,
    );
  // Inlined rather than bound, since a bound value in select and group by is two parameters Postgres can't match.
  return sql<string>`(array[${sql.raw(keys.join(","))}]::text[])[width_bucket(extract(epoch from ${orderDate})::double precision, array[${sql.raw(thresholds.join(","))}]::double precision[])]`;
}

/** Loads the product and variant names of a store's variants in the store's default language, for naming items of orders placed in another language. */
export async function loadStoreItemNames(
  db: Database,
  storeId: string,
  variantIds: (string | null)[],
) {
  const ids = [
    ...new Set(variantIds.filter((id): id is string => id !== null)),
  ];
  const names: StoreItemNames = { defaultLocale: null, byVariant: new Map() };
  if (ids.length === 0) return names;

  const rows = await db
    .select({
      id: variants.id,
      defaultLocale: stores.defaultLocale,
      productName: productTranslations.name,
      variantName: sql<string>`coalesce(${variantTranslations.name}, ${variants.name})`,
    })
    .from(variants)
    .innerJoin(stores, eq(stores.id, variants.storeId))
    .leftJoin(
      productTranslations,
      and(
        eq(productTranslations.productId, variants.productId),
        eq(productTranslations.storeId, variants.storeId),
        eq(productTranslations.locale, stores.defaultLocale),
      ),
    )
    .leftJoin(
      variantTranslations,
      and(
        eq(variantTranslations.variantId, variants.id),
        eq(variantTranslations.storeId, variants.storeId),
        eq(variantTranslations.locale, stores.defaultLocale),
      ),
    )
    .where(and(eq(variants.storeId, storeId), inArray(variants.id, ids)));
  for (const row of rows) {
    names.defaultLocale = row.defaultLocale;
    names.byVariant.set(row.id, {
      productName: row.productName,
      variantName: row.variantName,
    });
  }
  return names;
}

interface StoreItemNames {
  defaultLocale: string | null;
  byVariant: Map<string, { productName: string | null; variantName: string }>;
}

/** Names an order item in the store's default language when its order was placed in another language, or a null locale for an item across orders, and keeps the name it was ordered under otherwise. */
export function getStoreItemName(
  names: StoreItemNames,
  item: { variantId: string | null; productName: string; variantName: string },
  locale: string | null,
) {
  const name =
    item.variantId && locale !== names.defaultLocale
      ? names.byVariant.get(item.variantId)
      : undefined;
  return {
    productName: name?.productName ?? item.productName,
    variantName: name?.variantName ?? item.variantName,
  };
}
