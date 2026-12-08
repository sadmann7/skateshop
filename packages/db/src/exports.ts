import { and, asc, eq, inArray } from "drizzle-orm";

import type { Database } from "./index.ts";

import {
  getStoreCustomersByKey,
  getStoreCustomersQuery,
  type ListStoreCustomersOptions,
} from "./customers.ts";
import { getStoreOrdersQuery, type ListStoreOrdersOptions } from "./orders.ts";
import { orderItems, orders, variants } from "./schema/index.ts";

export type ExportStoreOrdersOptions = Omit<
  ListStoreOrdersOptions,
  "page" | "perPage" | "now"
>;

/** Reads every order of a store that matches the orders list's filters, in the list's order, a batch at a time with line items. */
export async function* exportStoreOrders(
  db: Database,
  storeId: string,
  options: ExportStoreOrdersOptions = {},
  batchSize = 500,
) {
  const { where, orderBy } = getStoreOrdersQuery(storeId, options);
  const ids = await db
    .select({ id: orders.id })
    .from(orders)
    .where(where)
    .orderBy(...orderBy);

  for (let start = 0; start < ids.length; start += batchSize) {
    yield await loadOrderBatch(
      db,
      storeId,
      ids.slice(start, start + batchSize).map((row) => row.id),
    );
  }
}

async function loadOrderBatch(db: Database, storeId: string, ids: string[]) {
  const [orderRows, itemRows] = await Promise.all([
    db
      .select({
        id: orders.id,
        status: orders.status,
        email: orders.email,
        currency: orders.currency,
        subtotal: orders.subtotal,
        discountCode: orders.discountCode,
        discountTotal: orders.discountTotal,
        shippingTotal: orders.shippingTotal,
        shippingRateName: orders.shippingRateName,
        taxTotal: orders.taxTotal,
        total: orders.total,
        refundedAmount: orders.refundedAmount,
        shippingAddress: orders.shippingAddress,
        trackingNumber: orders.trackingNumber,
        paidAt: orders.paidAt,
        createdAt: orders.createdAt,
      })
      .from(orders)
      .where(and(eq(orders.storeId, storeId), inArray(orders.id, ids))),
    db
      .select({
        orderId: orderItems.orderId,
        productName: orderItems.productName,
        variantName: orderItems.variantName,
        sku: variants.sku,
        unitPrice: orderItems.unitPrice,
        quantity: orderItems.quantity,
        refundedQuantity: orderItems.refundedQuantity,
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
        and(eq(orderItems.storeId, storeId), inArray(orderItems.orderId, ids)),
      )
      .orderBy(asc(orderItems.productName), asc(orderItems.id)),
  ]);

  const itemsByOrder = new Map<string, typeof itemRows>();
  for (const item of itemRows) {
    const items = itemsByOrder.get(item.orderId);
    if (items) items.push(item);
    else itemsByOrder.set(item.orderId, [item]);
  }
  const orderById = new Map(orderRows.map((order) => [order.id, order]));
  return ids.flatMap((id) => {
    const order = orderById.get(id);
    return order ? [{ ...order, items: itemsByOrder.get(id) ?? [] }] : [];
  });
}

export type StoreOrderExport = Awaited<
  ReturnType<typeof loadOrderBatch>
>[number];

export type ExportStoreCustomersOptions = Omit<
  ListStoreCustomersOptions,
  "page" | "perPage"
>;

/** Reads every customer of a store that matches the customers list's filters, in the list's order, a batch at a time. */
export async function* exportStoreCustomers(
  db: Database,
  storeId: string,
  options: ExportStoreCustomersOptions = {},
  batchSize = 1000,
) {
  const { customers, where, orderBy } = getStoreCustomersQuery(
    db,
    storeId,
    options,
  );
  const keys = await db
    .select({ key: customers.key })
    .from(customers)
    .where(where)
    .orderBy(...orderBy);

  for (let start = 0; start < keys.length; start += batchSize) {
    const batchKeys = keys
      .slice(start, start + batchSize)
      .map((row) => row.key);
    const rows = await getStoreCustomersByKey(db, storeId, batchKeys);
    const customerByKey = new Map(rows.map(({ key, ...row }) => [key, row]));
    yield batchKeys.flatMap((key) => {
      const customer = customerByKey.get(key);
      return customer ? [customer] : [];
    });
  }
}

export type StoreCustomerExport = Omit<
  Awaited<ReturnType<typeof getStoreCustomersByKey>>[number],
  "key"
>;
