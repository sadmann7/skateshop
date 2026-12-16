import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";

import type { Database } from "./index.ts";

import {
  type Order,
  orderItems,
  orders,
  productImages,
  products,
  productTranslations,
  stores,
  variants,
} from "./schema/index.ts";

export const maxApiPageSize = 100;

export interface ApiPage {
  limit: number;
  startingAfter?: string;
}

export type ApiOrderStatus = Exclude<Order["status"], "pending">;

export const apiOrderStatuses: readonly ApiOrderStatus[] = [
  "paid",
  "fulfilled",
  "canceled",
  "refunded",
];

function toPage<Row extends { id: string }>(rows: Row[], limit: number) {
  return { rows: rows.slice(0, limit), hasMore: rows.length > limit };
}

function iso(date: Date | null) {
  return date ? date.toISOString() : null;
}

async function loadProducts(
  db: Database,
  storeId: string,
  filter: { productId?: string; page?: ApiPage },
) {
  const { page } = filter;
  const cursor = page?.startingAfter
    ? db
        .select({ createdAt: products.createdAt, id: products.id })
        .from(products)
        .where(
          and(
            eq(products.storeId, storeId),
            eq(products.id, page.startingAfter),
          ),
        )
    : null;
  if (cursor && (await cursor).length === 0) return null;

  const rows = await db
    .select({
      id: products.id,
      status: products.status,
      currency: stores.currency,
      name: productTranslations.name,
      slug: productTranslations.slug,
      description: productTranslations.description,
      createdAt: products.createdAt,
      updatedAt: products.updatedAt,
    })
    .from(products)
    .innerJoin(stores, eq(stores.id, products.storeId))
    .leftJoin(
      productTranslations,
      and(
        eq(productTranslations.productId, products.id),
        eq(productTranslations.locale, stores.defaultLocale),
      ),
    )
    .where(
      and(
        eq(products.storeId, storeId),
        filter.productId ? eq(products.id, filter.productId) : undefined,
        cursor
          ? sql`(${products.createdAt}, ${products.id}) < (select created_at, id from (${cursor}) as cursor)`
          : undefined,
      ),
    )
    .orderBy(desc(products.createdAt), desc(products.id))
    .limit(page ? page.limit + 1 : 1);
  const { rows: pageRows, hasMore } = toPage(rows, page?.limit ?? 1);
  const ids = pageRows.map((row) => row.id);
  const [variantRows, imageRows] = ids.length
    ? await Promise.all([
        db
          .select({
            id: variants.id,
            productId: variants.productId,
            name: variants.name,
            sku: variants.sku,
            price: variants.price,
            inventory: variants.inventory,
            options: variants.options,
          })
          .from(variants)
          .where(
            and(
              eq(variants.storeId, storeId),
              inArray(variants.productId, ids),
            ),
          )
          .orderBy(asc(variants.position), asc(variants.id)),
        db
          .select({
            productId: productImages.productId,
            url: productImages.url,
            alt: productImages.alt,
          })
          .from(productImages)
          .where(
            and(
              eq(productImages.storeId, storeId),
              inArray(productImages.productId, ids),
            ),
          )
          .orderBy(asc(productImages.position), asc(productImages.id)),
      ])
    : [[], []];

  return {
    hasMore,
    data: pageRows.map((row) => ({
      object: "product" as const,
      id: row.id,
      status: row.status,
      name: row.name,
      slug: row.slug,
      description: row.description,
      currency: row.currency,
      variants: variantRows
        .filter((variant) => variant.productId === row.id)
        .map((variant) => ({
          object: "variant" as const,
          id: variant.id,
          name: variant.name,
          sku: variant.sku,
          price: variant.price,
          inventory: variant.inventory,
          options: variant.options,
        })),
      images: imageRows
        .filter((image) => image.productId === row.id)
        .map((image) => ({ url: image.url, alt: image.alt })),
      created_at: iso(row.createdAt),
      updated_at: iso(row.updatedAt),
    })),
  };
}

/** Lists one page of a store's products for the API, newest first, or null when the cursor isn't one of the store's products. */
export async function listApiProducts(
  db: Database,
  storeId: string,
  page: ApiPage,
) {
  return loadProducts(db, storeId, { page });
}

/** Loads one of a store's products for the API. */
export async function getApiProduct(
  db: Database,
  storeId: string,
  productId: string,
) {
  const result = await loadProducts(db, storeId, { productId });
  return result?.data[0] ?? null;
}

async function loadOrders(
  db: Database,
  storeId: string,
  filter: { orderId?: string; status?: ApiOrderStatus; page?: ApiPage },
) {
  const { page } = filter;
  const cursor = page?.startingAfter
    ? db
        .select({ createdAt: orders.createdAt, id: orders.id })
        .from(orders)
        .where(
          and(
            eq(orders.storeId, storeId),
            eq(orders.id, page.startingAfter),
            ne(orders.status, "pending"),
          ),
        )
    : null;
  if (cursor && (await cursor).length === 0) return null;

  const rows = await db
    .select({
      id: orders.id,
      status: orders.status,
      email: orders.email,
      locale: orders.locale,
      currency: orders.currency,
      subtotal: orders.subtotal,
      shippingTotal: orders.shippingTotal,
      discountTotal: orders.discountTotal,
      discountCode: orders.discountCode,
      taxTotal: orders.taxTotal,
      total: orders.total,
      refundedAmount: orders.refundedAmount,
      shippingAddress: orders.shippingAddress,
      shippingRateName: orders.shippingRateName,
      trackingNumber: orders.trackingNumber,
      createdAt: orders.createdAt,
      paidAt: orders.paidAt,
      shippedAt: orders.shippedAt,
      refundedAt: orders.refundedAt,
      canceledAt: orders.canceledAt,
    })
    .from(orders)
    .where(
      and(
        eq(orders.storeId, storeId),
        ne(orders.status, "pending"),
        filter.orderId ? eq(orders.id, filter.orderId) : undefined,
        filter.status ? eq(orders.status, filter.status) : undefined,
        cursor
          ? sql`(${orders.createdAt}, ${orders.id}) < (select created_at, id from (${cursor}) as cursor)`
          : undefined,
      ),
    )
    .orderBy(desc(orders.createdAt), desc(orders.id))
    .limit(page ? page.limit + 1 : 1);
  const { rows: pageRows, hasMore } = toPage(rows, page?.limit ?? 1);
  const ids = pageRows.map((row) => row.id);
  const items = ids.length
    ? await db
        .select({
          id: orderItems.id,
          orderId: orderItems.orderId,
          variantId: orderItems.variantId,
          productId: variants.productId,
          productName: orderItems.productName,
          variantName: orderItems.variantName,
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
          and(
            eq(orderItems.storeId, storeId),
            inArray(orderItems.orderId, ids),
          ),
        )
        .orderBy(asc(orderItems.id))
    : [];

  return {
    hasMore,
    data: pageRows.map((row) => ({
      object: "order" as const,
      id: row.id,
      status: row.status,
      email: row.email,
      locale: row.locale,
      currency: row.currency,
      subtotal: row.subtotal,
      shipping_total: row.shippingTotal,
      discount_total: row.discountTotal,
      discount_code: row.discountCode,
      tax_total: row.taxTotal,
      total: row.total,
      refunded_amount: row.refundedAmount,
      shipping_address: row.shippingAddress
        ? {
            name: row.shippingAddress.name,
            line1: row.shippingAddress.line1,
            line2: row.shippingAddress.line2 ?? null,
            city: row.shippingAddress.city,
            state: row.shippingAddress.state ?? null,
            postal_code: row.shippingAddress.postalCode,
            country: row.shippingAddress.country,
          }
        : null,
      shipping_rate_name: row.shippingRateName,
      tracking_number: row.trackingNumber,
      items: items
        .filter((item) => item.orderId === row.id)
        .map((item) => ({
          object: "order_item" as const,
          id: item.id,
          product_id: item.productId,
          variant_id: item.variantId,
          product_name: item.productName,
          variant_name: item.variantName,
          unit_price: item.unitPrice,
          quantity: item.quantity,
          refunded_quantity: item.refundedQuantity,
        })),
      created_at: iso(row.createdAt),
      paid_at: iso(row.paidAt),
      shipped_at: iso(row.shippedAt),
      refunded_at: iso(row.refundedAt),
      canceled_at: iso(row.canceledAt),
    })),
  };
}

/** Lists one page of a store's orders for the API, newest first and without checkouts still in progress, or null when the cursor isn't one of the store's orders. */
export async function listApiOrders(
  db: Database,
  storeId: string,
  page: ApiPage & { status?: ApiOrderStatus },
) {
  return loadOrders(db, storeId, { page, status: page.status });
}

/** Loads one of a store's orders for the API, unless its checkout is still in progress. */
export async function getApiOrder(
  db: Database,
  storeId: string,
  orderId: string,
) {
  const result = await loadOrders(db, storeId, { orderId });
  return result?.data[0] ?? null;
}
