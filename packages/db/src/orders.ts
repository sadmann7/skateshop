import { and, asc, count, desc, eq, gte, inArray, or, sql } from "drizzle-orm";

import type { Database } from "./index.ts";

import {
  type Order,
  orderItems,
  orders,
  productImages,
  variants,
} from "./schema/index.ts";

export type OrderStatus = Order["status"];

export interface ListStoreOrdersOptions {
  status?: OrderStatus;
  query?: string;
  page?: number;
  pageSize?: number;
  now?: Date;
}

function escapeLike(value: string) {
  return value
    .replaceAll("\\", "\\\\")
    .replaceAll("%", "\\%")
    .replaceAll("_", "\\_");
}

/** Lists a store's orders with status counts, last-30-day paid sales, search and pagination. */
export async function listStoreOrders(
  db: Database,
  storeId: string,
  options: ListStoreOrdersOptions = {},
) {
  const requestedPage =
    typeof options.page === "number" &&
    Number.isFinite(options.page) &&
    options.page >= 1
      ? Math.min(Math.floor(options.page), 1_000_000)
      : 1;
  const pageSize = Math.min(
    100,
    Math.max(1, Math.floor(options.pageSize ?? 20)),
  );
  const search = options.query?.trim().replace(/^#/, "") ?? "";
  const now = options.now ?? new Date();
  const since = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  const filters = [eq(orders.storeId, storeId)];
  if (options.status) {
    filters.push(eq(orders.status, options.status));
  }
  if (search) {
    const pattern = `%${escapeLike(search)}%`;
    const match = or(
      sql`coalesce(${orders.email}, '') ilike ${pattern} escape '\\'`,
      sql`${orders.id}::text ilike ${pattern} escape '\\'`,
    );
    if (match) filters.push(match);
  }
  const where = and(...filters);

  const [statusRows, [recentRow], [filteredRow]] = await Promise.all([
    db
      .select({ status: orders.status, count: count() })
      .from(orders)
      .where(eq(orders.storeId, storeId))
      .groupBy(orders.status),
    db
      .select({
        count: count(),
        total: sql<number>`coalesce(sum(${orders.total} - ${orders.refundedAmount}), 0)::double precision`,
      })
      .from(orders)
      .where(
        and(
          eq(orders.storeId, storeId),
          inArray(orders.status, ["paid", "fulfilled"]),
          gte(sql`coalesce(${orders.paidAt}, ${orders.createdAt})`, since),
        ),
      ),
    db.select({ count: count() }).from(orders).where(where),
  ]);

  const filteredTotal = filteredRow?.count ?? 0;
  const maxPage = Math.max(1, Math.ceil(filteredTotal / pageSize));
  const page = Math.min(requestedPage, maxPage);

  const pageRows =
    filteredTotal === 0
      ? []
      : await db
          .select({
            id: orders.id,
            status: orders.status,
            email: orders.email,
            locale: orders.locale,
            currency: orders.currency,
            subtotal: orders.subtotal,
            total: orders.total,
            paidAt: orders.paidAt,
            createdAt: orders.createdAt,
          })
          .from(orders)
          .where(where)
          .orderBy(desc(orders.createdAt), desc(orders.id))
          .limit(pageSize)
          .offset((page - 1) * pageSize);

  const counts: Record<"all" | OrderStatus, number> = {
    all: 0,
    pending: 0,
    paid: 0,
    fulfilled: 0,
    canceled: 0,
    refunded: 0,
  };
  for (const row of statusRows) {
    counts[row.status] = row.count;
    counts.all += row.count;
  }

  const orderIds = pageRows.map((row) => row.id);
  const itemRows =
    orderIds.length === 0
      ? []
      : await db
          .select({
            orderId: orderItems.orderId,
            productName: orderItems.productName,
            variantName: orderItems.variantName,
            quantity: orderItems.quantity,
          })
          .from(orderItems)
          .where(
            and(
              eq(orderItems.storeId, storeId),
              inArray(orderItems.orderId, orderIds),
            ),
          )
          .orderBy(asc(orderItems.productName));

  const itemsByOrder = new Map<
    string,
    { quantity: number; labels: string[] }
  >();
  for (const item of itemRows) {
    const entry = itemsByOrder.get(item.orderId) ?? { quantity: 0, labels: [] };
    entry.quantity += item.quantity;
    entry.labels.push(
      item.variantName && item.variantName !== "Default"
        ? `${item.productName} ${item.variantName}`
        : item.productName,
    );
    itemsByOrder.set(item.orderId, entry);
  }

  return {
    orders: pageRows.map((row) => {
      const summary = itemsByOrder.get(row.id);
      return {
        ...row,
        itemCount: summary?.quantity ?? 0,
        itemSummary: summary?.labels.join(", ") ?? "",
      };
    }),
    counts,
    filteredTotal,
    page,
    pageSize,
    last30Days: {
      count: recentRow?.count ?? 0,
      total: recentRow?.total ?? 0,
    },
  };
}

/** Loads one order of a store with its line items, variant SKUs and lead product thumbnails. */
export async function getStoreOrder(
  db: Database,
  storeId: string,
  orderId: string,
) {
  const [order] = await db
    .select({
      id: orders.id,
      status: orders.status,
      email: orders.email,
      locale: orders.locale,
      currency: orders.currency,
      subtotal: orders.subtotal,
      applicationFee: orders.applicationFee,
      total: orders.total,
      stripeAccountId: orders.stripeAccountId,
      stripeCheckoutSessionId: orders.stripeCheckoutSessionId,
      stripePaymentIntentId: orders.stripePaymentIntentId,
      shippingAddress: orders.shippingAddress,
      shippingTotal: orders.shippingTotal,
      shippingRateName: orders.shippingRateName,
      trackingNumber: orders.trackingNumber,
      refundedAmount: orders.refundedAmount,
      paidAt: orders.paidAt,
      shippedAt: orders.shippedAt,
      refundedAt: orders.refundedAt,
      createdAt: orders.createdAt,
      updatedAt: orders.updatedAt,
    })
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.storeId, storeId)));

  if (!order) return undefined;

  const rawItems = await db
    .select({
      id: orderItems.id,
      variantId: orderItems.variantId,
      productId: variants.productId,
      sku: variants.sku,
      productName: orderItems.productName,
      variantName: orderItems.variantName,
      unitPrice: orderItems.unitPrice,
      quantity: orderItems.quantity,
    })
    .from(orderItems)
    .leftJoin(
      variants,
      and(
        eq(variants.id, orderItems.variantId),
        eq(variants.storeId, orderItems.storeId),
      ),
    )
    .where(
      and(eq(orderItems.orderId, order.id), eq(orderItems.storeId, storeId)),
    )
    .orderBy(asc(orderItems.productName), asc(orderItems.variantName));

  const productIds = [
    ...new Set(
      rawItems.flatMap((item) => (item.productId ? [item.productId] : [])),
    ),
  ];

  const imageRows =
    productIds.length === 0
      ? []
      : await db
          .select({
            productId: productImages.productId,
            url: productImages.url,
            alt: productImages.alt,
          })
          .from(productImages)
          .where(
            and(
              eq(productImages.storeId, storeId),
              inArray(productImages.productId, productIds),
            ),
          )
          .orderBy(asc(productImages.position), asc(productImages.createdAt));

  const leadImageByProduct = new Map<
    string,
    { url: string; alt: string | null }
  >();
  for (const image of imageRows) {
    if (!leadImageByProduct.has(image.productId)) {
      leadImageByProduct.set(image.productId, {
        url: image.url,
        alt: image.alt,
      });
    }
  }

  return {
    ...order,
    items: rawItems.map((item) => ({
      id: item.id,
      productName: item.productName,
      variantName: item.variantName,
      sku: item.sku ?? null,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      image: item.productId
        ? (leadImageByProduct.get(item.productId) ?? null)
        : null,
    })),
  };
}

export type StoreOrderDetail = NonNullable<
  Awaited<ReturnType<typeof getStoreOrder>>
>;
