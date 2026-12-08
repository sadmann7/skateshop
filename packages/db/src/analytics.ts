import {
  and,
  count,
  countDistinct,
  eq,
  gte,
  inArray,
  isNotNull,
  lt,
  or,
  sql,
} from "drizzle-orm";

import type { Database } from "./index.ts";

import {
  defaultSalesRange,
  getSalesWindow,
  type SalesRange,
} from "./sales-window.ts";
import {
  collectionTranslations,
  orderItems,
  orders,
  productCollections,
  productTranslations,
  variants,
} from "./schema/index.ts";

export interface StoreAnalyticsOptions {
  now?: Date;
  range?: SalesRange;
}

interface RankedRow {
  key: string;
  name: string;
  detail?: string;
  revenue: number;
  units: number;
}

function byNet(a: { net: number }, b: { net: number }) {
  return b.net - a.net;
}

const soldStatuses = ["paid", "fulfilled", "refunded"] as const;

// Refund-and-cancel leaves a paid order canceled, so paid_at tells it apart from an expired checkout.
const wasPaid = or(
  inArray(orders.status, [...soldStatuses]),
  and(eq(orders.status, "canceled"), isNotNull(orders.paidAt)),
);

/** Loads best sellers, sales by country, language and collection, discount codes, refunds and new versus returning buyers for one store over a range. */
export async function getStoreAnalytics(
  db: Database,
  store: { id: string; defaultLocale: string },
  options: StoreAnalyticsOptions = {},
) {
  const now = options.now ?? new Date();
  const range = options.range ?? defaultSalesRange;
  const salesWindow = getSalesWindow(range, now);

  const orderDateExpr = sql`coalesce(${orders.paidAt}, ${orders.createdAt})`;
  const bucketExpr = sql<string>`to_char((${orderDateExpr} at time zone 'UTC'), ${sql.raw(salesWindow.unit === "month" ? "'YYYY-MM'" : "'YYYY-MM-DD'")})`;
  const soldBetween = (start: Date, end: Date) =>
    and(
      eq(orders.storeId, store.id),
      wasPaid,
      gte(orderDateExpr, start),
      lt(orderDateExpr, end),
    );
  const inRange = soldBetween(salesWindow.start, salesWindow.end);
  const netExpr = sql<number>`coalesce(sum(${orders.total} - ${orders.refundedAmount}), 0)::double precision`;
  const itemUnitsExpr = sql<number>`coalesce(sum(${orderItems.quantity} - ${orderItems.refundedQuantity}), 0)::double precision`;
  const itemRevenueExpr = sql<number>`coalesce(sum(${orderItems.unitPrice} * (${orderItems.quantity} - ${orderItems.refundedQuantity})), 0)::double precision`;
  const itemsJoin = and(
    eq(orders.id, orderItems.orderId),
    eq(orders.storeId, orderItems.storeId),
  );
  const variantsJoin = and(
    eq(variants.id, orderItems.variantId),
    eq(variants.storeId, orderItems.storeId),
  );
  const countryExpr = sql<
    string | null
  >`upper(${orders.shippingAddress}->>'country')`;
  const buyerExpr = sql<string>`lower(${orders.email})`;

  const [
    bucketRows,
    productRows,
    variantRows,
    countryRows,
    languageRows,
    collectionRows,
    discountRows,
    buyerRows,
  ] = await Promise.all([
    db
      .select({
        bucket: bucketExpr,
        orders: count(),
        gross: sql<number>`coalesce(sum(${orders.total}), 0)::double precision`,
        refunded: sql<number>`coalesce(sum(${orders.refundedAmount}), 0)::double precision`,
        discounts: sql<number>`coalesce(sum(${orders.discountTotal}), 0)::double precision`,
      })
      .from(orders)
      .where(
        or(
          inRange,
          soldBetween(salesWindow.previousStart, salesWindow.previousEnd),
        ),
      )
      .groupBy(bucketExpr),
    db
      .select({
        productId: variants.productId,
        name: sql<string>`coalesce(max(${productTranslations.name}), max(${orderItems.productName}))`,
        revenue: itemRevenueExpr,
        units: itemUnitsExpr,
      })
      .from(orderItems)
      .innerJoin(orders, itemsJoin)
      .leftJoin(variants, variantsJoin)
      .leftJoin(
        productTranslations,
        and(
          eq(productTranslations.productId, variants.productId),
          eq(productTranslations.storeId, variants.storeId),
          eq(productTranslations.locale, store.defaultLocale),
        ),
      )
      .where(and(eq(orderItems.storeId, store.id), inRange))
      .groupBy(
        variants.productId,
        sql`case when ${variants.productId} is null then ${orderItems.productName} end`,
      ),
    db
      .select({
        variantId: orderItems.variantId,
        productName: sql<string>`max(${orderItems.productName})`,
        variantName: sql<string>`max(${orderItems.variantName})`,
        revenue: itemRevenueExpr,
        units: itemUnitsExpr,
      })
      .from(orderItems)
      .innerJoin(orders, itemsJoin)
      .where(and(eq(orderItems.storeId, store.id), inRange))
      .groupBy(
        orderItems.variantId,
        sql`case when ${orderItems.variantId} is null then ${orderItems.productName} || ' ' || ${orderItems.variantName} end`,
      ),
    db
      .select({ country: countryExpr, orders: count(), net: netExpr })
      .from(orders)
      .where(inRange)
      .groupBy(countryExpr),
    db
      .select({ locale: orders.locale, orders: count(), net: netExpr })
      .from(orders)
      .where(inRange)
      .groupBy(orders.locale),
    db
      .select({
        collectionId: productCollections.collectionId,
        name: sql<string | null>`max(${collectionTranslations.name})`,
        orders: countDistinct(orders.id),
        revenue: itemRevenueExpr,
        units: itemUnitsExpr,
      })
      .from(orderItems)
      .innerJoin(orders, itemsJoin)
      .innerJoin(variants, variantsJoin)
      .innerJoin(
        productCollections,
        and(
          eq(productCollections.productId, variants.productId),
          eq(productCollections.storeId, variants.storeId),
        ),
      )
      .leftJoin(
        collectionTranslations,
        and(
          eq(
            collectionTranslations.collectionId,
            productCollections.collectionId,
          ),
          eq(collectionTranslations.storeId, productCollections.storeId),
          eq(collectionTranslations.locale, store.defaultLocale),
        ),
      )
      .where(and(eq(orderItems.storeId, store.id), inRange))
      .groupBy(productCollections.collectionId),
    db
      .select({
        code: sql<string>`upper(${orders.discountCode})`,
        orders: count(),
        net: netExpr,
        discount: sql<number>`coalesce(sum(${orders.discountTotal}), 0)::double precision`,
      })
      .from(orders)
      .where(and(inRange, isNotNull(orders.discountCode)))
      .groupBy(sql`upper(${orders.discountCode})`),
    db
      .select({
        email: buyerExpr,
        firstAt: sql<Date | string>`min(${orderDateExpr})`,
        orders: sql<number>`(count(*) filter (where ${orderDateExpr} >= ${salesWindow.start}))::int`,
        net: sql<number>`coalesce(sum(${orders.total} - ${orders.refundedAmount}) filter (where ${orderDateExpr} >= ${salesWindow.start}), 0)::double precision`,
      })
      .from(orders)
      .where(
        and(
          eq(orders.storeId, store.id),
          wasPaid,
          isNotNull(orders.email),
          lt(orderDateExpr, salesWindow.end),
        ),
      )
      .groupBy(buyerExpr)
      .having(
        sql`count(*) filter (where ${orderDateExpr} >= ${salesWindow.start}) > 0`,
      ),
  ]);

  const rowsByBucket = new Map(bucketRows.map((row) => [row.bucket, row]));
  const series = salesWindow.buckets.map((bucket) => {
    const current = rowsByBucket.get(bucket.key);
    const previous = rowsByBucket.get(bucket.previousKey);
    return {
      key: bucket.key,
      previousKey: bucket.previousKey,
      gross: current?.gross ?? 0,
      refunded: current?.refunded ?? 0,
      previousGross: previous?.gross ?? 0,
      previousRefunded: previous?.refunded ?? 0,
    };
  });

  const totals = { orders: 0, gross: 0, refunded: 0, discounts: 0 };
  const previousTotals = { orders: 0, gross: 0, refunded: 0, discounts: 0 };
  for (const bucket of salesWindow.buckets) {
    const current = rowsByBucket.get(bucket.key);
    const previous = rowsByBucket.get(bucket.previousKey);
    if (current) {
      totals.orders += current.orders;
      totals.gross += current.gross;
      totals.refunded += current.refunded;
      totals.discounts += current.discounts;
    }
    if (previous) {
      previousTotals.orders += previous.orders;
      previousTotals.gross += previous.gross;
      previousTotals.refunded += previous.refunded;
      previousTotals.discounts += previous.discounts;
    }
  }

  const products: RankedRow[] = productRows
    .filter((row) => row.units > 0)
    .map((row) => ({
      key: row.productId ?? `name:${row.name}`,
      name: row.name,
      revenue: row.revenue,
      units: row.units,
    }));
  const productVariants: RankedRow[] = variantRows
    .filter((row) => row.units > 0)
    .map((row) => ({
      key: row.variantId ?? `name:${row.productName} ${row.variantName}`,
      name: row.productName,
      detail: row.variantName === "Default" ? undefined : row.variantName,
      revenue: row.revenue,
      units: row.units,
    }));

  let newBuyers = 0;
  let newBuyerSales = 0;
  let returningBuyers = 0;
  let returningBuyerSales = 0;
  for (const row of buyerRows) {
    if (new Date(row.firstAt) >= salesWindow.start) {
      newBuyers += 1;
      newBuyerSales += row.net;
    } else {
      returningBuyers += 1;
      returningBuyerSales += row.net;
    }
  }

  return {
    range,
    unit: salesWindow.unit,
    totals: { ...totals, net: totals.gross - totals.refunded },
    previousTotals: {
      ...previousTotals,
      net: previousTotals.gross - previousTotals.refunded,
    },
    series,
    bestSellers: {
      products: topBy(products),
      variants: topBy(productVariants),
    },
    countries: countryRows
      .map((row) => ({
        country: row.country,
        orders: row.orders,
        net: row.net,
      }))
      .sort(byNet),
    languages: languageRows
      .map((row) => ({ locale: row.locale, orders: row.orders, net: row.net }))
      .sort(byNet),
    collections: collectionRows
      .filter((row) => row.units > 0)
      .map((row) => ({
        collectionId: row.collectionId,
        name: row.name,
        orders: row.orders,
        revenue: row.revenue,
        units: row.units,
      }))
      .sort((a, b) => b.revenue - a.revenue),
    discountCodes: discountRows
      .map((row) => ({
        code: row.code,
        orders: row.orders,
        net: row.net,
        discount: row.discount,
      }))
      .sort((a, b) => b.orders - a.orders || b.net - a.net),
    buyers: {
      new: { buyers: newBuyers, net: newBuyerSales },
      returning: { buyers: returningBuyers, net: returningBuyerSales },
    },
  };
}

function topBy(rows: RankedRow[], limit = 10) {
  const byName = (a: RankedRow, b: RankedRow) => a.name.localeCompare(b.name);
  return {
    revenue: [...rows]
      .sort((a, b) => b.revenue - a.revenue || byName(a, b))
      .slice(0, limit),
    units: [...rows]
      .sort((a, b) => b.units - a.units || byName(a, b))
      .slice(0, limit),
  };
}

export type StoreAnalytics = Awaited<ReturnType<typeof getStoreAnalytics>>;
