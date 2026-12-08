import { and, asc, count, desc, eq, inArray, lte, or, sql } from "drizzle-orm";

import type { Database } from "./index.ts";

import {
  defaultSalesRange,
  getSalesWindow,
  type SalesRange,
} from "./sales-window.ts";
import {
  getStoreItemName,
  loadStoreItemNames,
  netSalesSum,
  orderDateBucket,
  soldOrdersOf,
} from "./sales.ts";
import {
  orderItems,
  orders,
  products,
  productTranslations,
  variants,
} from "./schema/index.ts";

export interface StoreOverviewOptions {
  now?: Date;
  range?: SalesRange;
  timeZone?: string;
  lowStockThreshold?: number;
}

/** Loads net sales and orders over a range and the one before it, recent orders, low-stock variants and missing translations for one store. */
export async function getStoreOverview(
  db: Database,
  store: { id: string; defaultLocale: string; locales: string[] },
  options: StoreOverviewOptions = {},
) {
  const now = options.now ?? new Date();
  const lowStockThreshold = options.lowStockThreshold ?? 5;

  const range = options.range ?? defaultSalesRange;
  const timeZone = options.timeZone ?? "UTC";
  const salesWindow = getSalesWindow(range, now, timeZone);
  const last30 = getSalesWindow("30d", now, timeZone);

  const bucketExpr = orderDateBucket(salesWindow);
  const paidBetween = (start: Date, end: Date) =>
    soldOrdersOf(store.id, start, end);
  const paidInRangeWhere = paidBetween(salesWindow.start, salesWindow.end);

  const [
    [productRow],
    [activeProductRow],
    [totalPaidRow],
    [pendingRow],
    bucketRows,
    [itemsRow],
    recentOrderRows,
    lowStockRows,
    [lowStockCountRow],
    [soldOutCountRow],
  ] = await Promise.all([
    db
      .select({ count: count() })
      .from(products)
      .where(eq(products.storeId, store.id)),
    db
      .select({ count: count() })
      .from(products)
      .where(
        and(eq(products.storeId, store.id), eq(products.status, "active")),
      ),
    db.select({ count: count() }).from(orders).where(soldOrdersOf(store.id)),
    db
      .select({ count: count() })
      .from(orders)
      .where(and(eq(orders.storeId, store.id), eq(orders.status, "pending"))),
    db
      .select({
        bucket: bucketExpr,
        orders: count(),
        total: netSalesSum,
      })
      .from(orders)
      .where(
        or(
          paidInRangeWhere,
          paidBetween(salesWindow.previousStart, salesWindow.previousEnd),
        ),
      )
      .groupBy(bucketExpr),
    db
      .select({
        quantity: sql<number>`coalesce(sum(${orderItems.quantity}), 0)::double precision`,
      })
      .from(orderItems)
      .innerJoin(
        orders,
        and(
          eq(orders.id, orderItems.orderId),
          eq(orders.storeId, orderItems.storeId),
        ),
      )
      .where(and(eq(orderItems.storeId, store.id), paidInRangeWhere)),
    db
      .select({
        id: orders.id,
        status: orders.status,
        currency: orders.currency,
        total: orders.total,
        paidAt: orders.paidAt,
        createdAt: orders.createdAt,
      })
      .from(orders)
      .where(eq(orders.storeId, store.id))
      .orderBy(desc(orders.createdAt), desc(orders.id))
      .limit(5),
    db
      .select({
        variantId: variants.id,
        productId: products.id,
        productName: productTranslations.name,
        variantName: variants.name,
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
        productTranslations,
        and(
          eq(productTranslations.productId, products.id),
          eq(productTranslations.storeId, products.storeId),
          eq(productTranslations.locale, store.defaultLocale),
        ),
      )
      .where(
        and(
          eq(variants.storeId, store.id),
          eq(products.status, "active"),
          lte(variants.inventory, lowStockThreshold),
        ),
      )
      .orderBy(
        asc(variants.inventory),
        asc(variants.position),
        asc(variants.id),
      )
      .limit(6),
    db
      .select({ count: count() })
      .from(variants)
      .innerJoin(
        products,
        and(
          eq(products.id, variants.productId),
          eq(products.storeId, variants.storeId),
        ),
      )
      .where(
        and(
          eq(variants.storeId, store.id),
          eq(products.status, "active"),
          lte(variants.inventory, lowStockThreshold),
        ),
      ),
    db
      .select({ count: count() })
      .from(variants)
      .innerJoin(
        products,
        and(
          eq(products.id, variants.productId),
          eq(products.storeId, variants.storeId),
        ),
      )
      .where(
        and(
          eq(variants.storeId, store.id),
          eq(products.status, "active"),
          eq(variants.inventory, 0),
        ),
      ),
  ]);

  const recentOrderIds = recentOrderRows.map((row) => row.id);
  const lowStockVariantIds = lowStockRows.map((row) => row.variantId);
  const checkedLocales = store.locales;

  const [recentItemRows, lowStockSoldRows, activeProducts] = await Promise.all([
    recentOrderIds.length === 0
      ? Promise.resolve([])
      : db
          .select({
            orderId: orderItems.orderId,
            locale: orders.locale,
            variantId: orderItems.variantId,
            productName: orderItems.productName,
            variantName: orderItems.variantName,
          })
          .from(orderItems)
          .innerJoin(
            orders,
            and(
              eq(orders.id, orderItems.orderId),
              eq(orders.storeId, orderItems.storeId),
            ),
          )
          .where(
            and(
              eq(orderItems.storeId, store.id),
              inArray(orderItems.orderId, recentOrderIds),
            ),
          )
          .orderBy(asc(orderItems.id)),
    lowStockVariantIds.length === 0
      ? Promise.resolve([])
      : db
          .select({
            variantId: orderItems.variantId,
            sold: sql<number>`coalesce(sum(${orderItems.quantity}), 0)::double precision`,
          })
          .from(orderItems)
          .innerJoin(
            orders,
            and(
              eq(orders.id, orderItems.orderId),
              eq(orders.storeId, orderItems.storeId),
            ),
          )
          .where(
            and(
              eq(orderItems.storeId, store.id),
              paidBetween(last30.start, last30.end),
              inArray(orderItems.variantId, lowStockVariantIds),
            ),
          )
          .groupBy(orderItems.variantId),
    checkedLocales.length === 0
      ? Promise.resolve([])
      : db.query.products.findMany({
          columns: { id: true },
          where: and(
            eq(products.storeId, store.id),
            eq(products.status, "active"),
          ),
          orderBy: [desc(products.updatedAt), asc(products.id)],
          with: {
            translations: {
              columns: { locale: true, name: true },
              orderBy: [asc(productTranslations.locale)],
            },
          },
        }),
  ]);

  const rowsByBucket = new Map(bucketRows.map((row) => [row.bucket, row]));
  const series = salesWindow.buckets.map((bucket) => {
    const current = rowsByBucket.get(bucket.key);
    const previous =
      bucket.previousKey === null
        ? undefined
        : rowsByBucket.get(bucket.previousKey);
    return {
      key: bucket.key,
      previousKey: bucket.previousKey,
      sales: current?.total ?? 0,
      orders: current?.orders ?? 0,
      previousSales: previous?.total ?? 0,
      previousOrders: previous?.orders ?? 0,
    };
  });
  const currentKeys = new Set(salesWindow.buckets.map((bucket) => bucket.key));
  let sales = 0;
  let orderCount = 0;
  let previousSales = 0;
  let previousOrders = 0;
  for (const row of bucketRows) {
    if (currentKeys.has(row.bucket)) {
      sales += row.total;
      orderCount += row.orders;
    } else {
      previousSales += row.total;
      previousOrders += row.orders;
    }
  }

  const itemNames = await loadStoreItemNames(
    db,
    store.id,
    recentItemRows.map((item) => item.variantId),
  );
  const recentLabelsByOrder = new Map<string, string[]>();
  for (const item of recentItemRows) {
    const labels = recentLabelsByOrder.get(item.orderId) ?? [];
    const { productName, variantName } = getStoreItemName(
      itemNames,
      item,
      item.locale,
    );
    labels.push(
      variantName && variantName !== "Default"
        ? `${productName} ${variantName}`
        : productName,
    );
    recentLabelsByOrder.set(item.orderId, labels);
  }
  for (const labels of recentLabelsByOrder.values()) {
    labels.sort((a, b) => a.localeCompare(b));
  }

  const soldByVariant = new Map<string, number>();
  for (const row of lowStockSoldRows) {
    if (row.variantId) soldByVariant.set(row.variantId, row.sold);
  }

  const fallbackNameByProduct = new Map<string, string>();
  const missingTranslations: {
    productId: string;
    productName: string;
    missingLocale: string;
  }[] = [];
  for (const product of activeProducts) {
    const present = new Set(
      product.translations.map((translation) => translation.locale),
    );
    const defaultName =
      product.translations.find(
        (translation) => translation.locale === store.defaultLocale,
      )?.name ??
      product.translations[0]?.name ??
      "Untitled product";
    fallbackNameByProduct.set(product.id, defaultName);
    if (missingTranslations.length >= 3) continue;
    for (const locale of checkedLocales) {
      if (!present.has(locale)) {
        missingTranslations.push({
          productId: product.id,
          productName: defaultName,
          missingLocale: locale,
        });
        break;
      }
    }
  }

  return {
    productCount: productRow?.count ?? 0,
    activeProductCount: activeProductRow?.count ?? 0,
    totalPaidOrders: totalPaidRow?.count ?? 0,
    range,
    unit: salesWindow.unit,
    firstDay: salesWindow.firstDay,
    lastDay: salesWindow.lastDay,
    sales,
    previousSales,
    orders: orderCount,
    previousOrders,
    pendingOrders: pendingRow?.count ?? 0,
    items: itemsRow?.quantity ?? 0,
    series,
    recentOrders: recentOrderRows.map((row) => ({
      ...row,
      itemSummary: recentLabelsByOrder.get(row.id)?.join(", ") ?? "",
    })),
    lowStockCount: lowStockCountRow?.count ?? 0,
    soldOutCount: soldOutCountRow?.count ?? 0,
    lowStockVariants: lowStockRows.map((row) => ({
      variantId: row.variantId,
      productId: row.productId,
      productName:
        row.productName ??
        fallbackNameByProduct.get(row.productId) ??
        "Untitled product",
      variantName: row.variantName,
      inventory: row.inventory,
      sold30d: soldByVariant.get(row.variantId) ?? 0,
    })),
    missingTranslations,
  };
}

export type StoreOverview = Awaited<ReturnType<typeof getStoreOverview>>;
