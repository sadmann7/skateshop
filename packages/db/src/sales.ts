import { and, eq, gte, inArray, lt, sql } from "drizzle-orm";

import type { Database } from "./index.ts";

import {
  orders,
  productTranslations,
  stores,
  variants,
  variantTranslations,
} from "./schema/index.ts";

/** Statuses of an order that counts as a sale, paid and not canceled, which every dashboard page and export counts the same way. */
export const soldOrderStatuses = ["paid", "fulfilled", "refunded"] as const;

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

/** Groups the order date into the day or month it falls on in a time zone, as YYYY-MM-DD or YYYY-MM. */
export function orderDateBucket(unit: "day" | "month", timeZone: string) {
  const zone = /^[\w+\-/]+$/.test(timeZone) ? timeZone : "UTC";
  const format = unit === "month" ? "YYYY-MM" : "YYYY-MM-DD";
  // Inlined rather than bound, since a bound value in select and group by is two parameters Postgres can't match.
  return sql<string>`to_char((${orderDate} at time zone ${sql.raw(`'${zone}'`)}), ${sql.raw(`'${format}'`)})`;
}

/** Loads the product and variant names of a store's variants in the store's default language, for naming order items the same way whatever language the buyer used. */
export async function loadStoreItemNames(
  db: Database,
  storeId: string,
  variantIds: (string | null)[],
) {
  const ids = [
    ...new Set(variantIds.filter((id): id is string => id !== null)),
  ];
  const names = new Map<
    string,
    { productName: string | null; variantName: string }
  >();
  if (ids.length === 0) return names;

  const rows = await db
    .select({
      id: variants.id,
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
    names.set(row.id, {
      productName: row.productName,
      variantName: row.variantName,
    });
  }
  return names;
}

/** Names an order item in the store's default language from loaded names, falling back to the name it was ordered under. */
export function getStoreItemName(
  names: Map<string, { productName: string | null; variantName: string }>,
  item: { variantId: string | null; productName: string; variantName: string },
) {
  const name = item.variantId ? names.get(item.variantId) : undefined;
  return {
    productName: name?.productName ?? item.productName,
    variantName: name?.variantName ?? item.variantName,
  };
}
