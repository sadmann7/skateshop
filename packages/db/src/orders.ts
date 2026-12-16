import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  inArray,
  lt,
  or,
  sql,
} from "drizzle-orm";

import type { Database } from "./index.ts";

import {
  getStoreItemName,
  loadStoreItemNames,
  netSalesSum,
  orderDate,
  soldOrdersOf,
} from "./sales.ts";
import {
  type Order,
  orderItems,
  orders,
  productImages,
  variants,
} from "./schema/index.ts";
import {
  clampTablePage,
  escapeLike,
  getKnownSorting,
  getTablePaging,
  type TablePageInput,
} from "./table-query.ts";

export type OrderStatus = Order["status"];

export const storeOrderSortIds = ["buyer", "total", "status", "date"] as const;

export type StoreOrderSortId = (typeof storeOrderSortIds)[number];

export interface ListStoreOrdersOptions extends TablePageInput<StoreOrderSortId> {
  statuses?: OrderStatus[];
  query?: string;
  /** Inclusive start of the order date, which is when it was paid or else created. */
  from?: Date;
  /** Exclusive end of the order date. */
  to?: Date;
  now?: Date;
}

/** Builds the filter and sort order shared by the orders list and its export. */
export function getStoreOrdersQuery(
  storeId: string,
  options: Omit<ListStoreOrdersOptions, "page" | "perPage" | "now">,
) {
  const search = options.query?.trim().replace(/^#/, "") ?? "";
  const filters = [eq(orders.storeId, storeId)];
  if (search) {
    const pattern = `%${escapeLike(search)}%`;
    const match = or(
      sql`coalesce(${orders.email}, '') ilike ${pattern} escape '\\'`,
      sql`${orders.id}::text ilike ${pattern} escape '\\'`,
    );
    if (match) filters.push(match);
  }
  if (options.from) filters.push(gte(orderDate, options.from));
  if (options.to) filters.push(lt(orderDate, options.to));
  const facetWhere = and(...filters);
  if (options.statuses && options.statuses.length > 0) {
    filters.push(inArray(orders.status, options.statuses));
  }

  const sortColumns = {
    buyer: sql`lower(${orders.email})`,
    total: orders.total,
    status: orders.status,
    date: orderDate,
  } satisfies Record<StoreOrderSortId, unknown>;
  const sorting = getKnownSorting(options.sorting, storeOrderSortIds);
  return {
    where: and(...filters),
    facetWhere,
    orderBy: [
      ...sorting.map((item) =>
        item.desc
          ? sql`${sortColumns[item.id]} desc nulls last`
          : sql`${sortColumns[item.id]} asc nulls last`,
      ),
      desc(orders.createdAt),
      desc(orders.id),
    ],
  };
}

/** Lists one page of a store's orders with status counts, sold orders and net sales under every filter but status, and search, filters and sorting done in the database. */
export async function listStoreOrders(
  db: Database,
  storeId: string,
  options: ListStoreOrdersOptions = {},
) {
  const paging = getTablePaging(options, 20);
  const { where, facetWhere, orderBy } = getStoreOrdersQuery(storeId, options);

  const [statusRows, [salesRow], [filteredRow], [storeRow]] = await Promise.all(
    [
      db
        .select({ status: orders.status, count: count() })
        .from(orders)
        .where(facetWhere)
        .groupBy(orders.status),
      db
        .select({ count: count(), total: netSalesSum })
        .from(orders)
        .where(and(facetWhere, soldOrdersOf(storeId))),
      db.select({ count: count() }).from(orders).where(where),
      db
        .select({ count: count() })
        .from(orders)
        .where(eq(orders.storeId, storeId)),
    ],
  );

  const filteredTotal = filteredRow?.count ?? 0;
  const page = clampTablePage(paging.page, paging.perPage, filteredTotal);

  const pageRows =
    filteredTotal === 0
      ? []
      : await db
          .select({
            id: orders.id,
            status: orders.status,
            email: orders.email,
            shippingName: sql<
              string | null
            >`${orders.shippingAddress}->>'name'`,
            locale: orders.locale,
            currency: orders.currency,
            subtotal: orders.subtotal,
            total: orders.total,
            paidAt: orders.paidAt,
            createdAt: orders.createdAt,
          })
          .from(orders)
          .where(where)
          .orderBy(...orderBy)
          .limit(paging.perPage)
          .offset((page - 1) * paging.perPage);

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
    perPage: paging.perPage,
    pageCount: Math.ceil(filteredTotal / paging.perPage),
    storeOrderCount: storeRow?.count ?? 0,
    sales: {
      count: salesRow?.count ?? 0,
      total: salesRow?.total ?? 0,
    },
  };
}

/** Loads one order of a store with its line items, variant SKUs and lead product thumbnails. */
/** The last four characters of the gift card that paid toward an order, for receipts. */
export function orderGiftCardLast4() {
  // Fully qualified, since a select from orders alone leaves its own columns unqualified.
  return sql<string | null>`(${sql.raw(
    `select right(card.code, 4) from skateshop.gift_card_transactions entry inner join skateshop.gift_cards card on card.id = entry.gift_card_id and card.store_id = entry.store_id where entry.order_id = "skateshop"."orders"."id" and entry.store_id = "skateshop"."orders"."store_id" and entry.kind = 'redeemed' order by entry.created_at limit 1`,
  )})`;
}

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
      discountCode: orders.discountCode,
      discountTotal: orders.discountTotal,
      taxTotal: orders.taxTotal,
      giftCardTotal: orders.giftCardTotal,
      giftCardLast4: orderGiftCardLast4(),
      trackingNumber: orders.trackingNumber,
      refundedAmount: orders.refundedAmount,
      paidAt: orders.paidAt,
      shippedAt: orders.shippedAt,
      refundedAt: orders.refundedAt,
      canceledAt: orders.canceledAt,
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
      refundedQuantity: orderItems.refundedQuantity,
      restockedQuantity: orderItems.restockedQuantity,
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

  const itemNames = await loadStoreItemNames(
    db,
    storeId,
    rawItems.map((item) => item.variantId),
  );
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
      productId: item.productId,
      productName: item.productName,
      variantName: item.variantName,
      storeProductName: getStoreItemName(itemNames, item, order.locale)
        .productName,
      storeVariantName: getStoreItemName(itemNames, item, order.locale)
        .variantName,
      sku: item.sku ?? null,
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      refundedQuantity: item.refundedQuantity,
      restockedQuantity: item.restockedQuantity,
      image: item.productId
        ? (leadImageByProduct.get(item.productId) ?? null)
        : null,
    })),
  };
}

export type StoreOrderDetail = NonNullable<
  Awaited<ReturnType<typeof getStoreOrder>>
>;
