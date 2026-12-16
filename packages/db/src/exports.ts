import { and, asc, eq, inArray } from "drizzle-orm";

import type { Database } from "./index.ts";

import {
  getOwnerProductsQuery,
  type ListOwnerProductsOptions,
} from "./catalog.ts";
import {
  getStoreCustomersByKey,
  getStoreCustomersQuery,
  type ListStoreCustomersOptions,
} from "./customers.ts";
import { getStoreOrdersQuery, type ListStoreOrdersOptions } from "./orders.ts";
import { soldOrderStatuses } from "./sales-window.ts";
import { getStoreItemName, loadStoreItemNames } from "./sales.ts";
import {
  orderItems,
  orders,
  productImages,
  productOptions,
  productOptionValues,
  products,
  productTranslations,
  variants,
} from "./schema/index.ts";

export type ExportStoreOrdersOptions = Omit<
  ListStoreOrdersOptions,
  "page" | "perPage" | "now"
>;

/** Reads every order of a store that matches the orders list's filters, only sold ones unless statuses are filtered, in the list's order, a batch at a time with line items named in the store's default language. */
export async function* exportStoreOrders(
  db: Database,
  storeId: string,
  options: ExportStoreOrdersOptions = {},
  batchSize = 500,
) {
  const { where, orderBy } = getStoreOrdersQuery(storeId, {
    ...options,
    statuses: options.statuses?.length
      ? options.statuses
      : [...soldOrderStatuses],
  });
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

interface StoreOrderExportItem {
  orderId: string;
  productName: string;
  variantName: string;
  sku: string | null;
  unitPrice: number;
  quantity: number;
  refundedQuantity: number;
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
        giftCardTotal: orders.giftCardTotal,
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
        locale: orders.locale,
        variantId: orderItems.variantId,
        productName: orderItems.productName,
        variantName: orderItems.variantName,
        sku: variants.sku,
        unitPrice: orderItems.unitPrice,
        quantity: orderItems.quantity,
        refundedQuantity: orderItems.refundedQuantity,
      })
      .from(orderItems)
      .innerJoin(
        orders,
        and(
          eq(orders.id, orderItems.orderId),
          eq(orders.storeId, orderItems.storeId),
        ),
      )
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
      .orderBy(asc(orderItems.id)),
  ]);
  const itemNames = await loadStoreItemNames(
    db,
    storeId,
    itemRows.map((item) => item.variantId),
  );

  const itemsByOrder = new Map<string, StoreOrderExportItem[]>();
  for (const { variantId, locale, ...row } of itemRows) {
    const item = {
      ...row,
      ...getStoreItemName(itemNames, { ...row, variantId }, locale),
    };
    const items = itemsByOrder.get(item.orderId);
    if (items) items.push(item);
    else itemsByOrder.set(item.orderId, [item]);
  }

  for (const items of itemsByOrder.values()) {
    items.sort((a, b) => a.productName.localeCompare(b.productName));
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

export type ExportStoreProductsOptions = Omit<
  ListOwnerProductsOptions,
  "page" | "perPage"
>;

/** Reads every product of a store that matches the products list's filters, in the list's order, a batch at a time with options, variants and images. */
export async function* exportStoreProducts(
  db: Database,
  storeId: string,
  options: ExportStoreProductsOptions,
  batchSize = 200,
) {
  const { where, orderBy, withJoins } = getOwnerProductsQuery(
    db,
    storeId,
    options,
  );
  const ids = await withJoins(
    db.select({ id: products.id }).from(products).$dynamic(),
  )
    .where(where)
    .orderBy(...orderBy);

  for (let start = 0; start < ids.length; start += batchSize) {
    yield await loadProductBatch(
      db,
      storeId,
      ids.slice(start, start + batchSize).map((row) => row.id),
      options.locale,
    );
  }
}

async function loadProductBatch(
  db: Database,
  storeId: string,
  ids: string[],
  locale: string,
) {
  const rows = await db.query.products.findMany({
    columns: { id: true, status: true },
    where: and(eq(products.storeId, storeId), inArray(products.id, ids)),
    with: {
      translations: {
        columns: { locale: true, name: true, description: true, slug: true },
        orderBy: [asc(productTranslations.locale)],
      },
      options: {
        columns: { name: true },
        orderBy: [asc(productOptions.position)],
        with: {
          values: {
            columns: { id: true, value: true },
            orderBy: [asc(productOptionValues.position)],
          },
        },
      },
      variants: {
        columns: { name: true, sku: true, price: true, inventory: true },
        orderBy: [asc(variants.position)],
        with: { optionValues: { columns: { valueId: true } } },
      },
      images: {
        columns: { url: true },
        orderBy: [asc(productImages.position), asc(productImages.createdAt)],
      },
    },
  });

  const productById = new Map(
    rows.map((product) => {
      const translation =
        product.translations.find((item) => item.locale === locale) ??
        product.translations[0];
      return [
        product.id,
        {
          status: product.status,
          slug: translation?.slug ?? "",
          name: translation?.name ?? "",
          description: translation?.description ?? null,
          options: product.options.map((option) => option.name),
          variants: product.variants.map((variant) => ({
            name: variant.name,
            sku: variant.sku,
            price: variant.price,
            inventory: variant.inventory,
            values: product.options.map(
              (option) =>
                option.values.find((value) =>
                  variant.optionValues.some(
                    (item) => item.valueId === value.id,
                  ),
                )?.value ?? "",
            ),
          })),
          images: product.images.map((image) => image.url),
        },
      ];
    }),
  );
  return ids.flatMap((id) => {
    const product = productById.get(id);
    return product ? [product] : [];
  });
}

export type StoreProductExport = Awaited<
  ReturnType<typeof loadProductBatch>
>[number];
