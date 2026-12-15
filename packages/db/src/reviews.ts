import { and, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";

import type { Database } from "./index.ts";

import {
  orderItems,
  orders,
  productReviews,
  productTranslations,
  stores,
  variants,
} from "./schema/index.ts";

export const reviewRatings = [1, 2, 3, 4, 5] as const;
export const maxReviewBodyLength = 2000;
export const maxReviewAuthorNameLength = 60;
export const storefrontReviewLimit = 20;

export interface ProductRating {
  average: number;
  count: number;
}

export interface ReviewInput {
  productId: string;
  rating: number;
  body: string;
  authorName: string;
  locale: string;
}

export type ParsedReview = Omit<ReviewInput, "body"> & { body: string | null };

export type ReviewInputError = "rating" | "authorName" | "body";

/** Trims a buyer's review and checks it fits the table's limits, giving the cleaned values or the field that doesn't. */
export function parseReviewInput(
  input: ReviewInput,
): { error: ReviewInputError } | { review: ParsedReview } {
  const { rating } = input;
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return { error: "rating" };
  }
  const authorName = input.authorName.replace(/\s+/g, " ").trim();
  if (!authorName || authorName.length > maxReviewAuthorNameLength) {
    return { error: "authorName" };
  }
  const body = input.body.replace(/\r\n?/g, "\n").trim();
  if (body.length > maxReviewBodyLength) return { error: "body" };
  return { review: { ...input, rating, authorName, body: body || null } };
}

/** Gives the name a review is signed with by default: the first word of the shipping name. */
export function getDefaultReviewAuthorName(shippingName: string | undefined) {
  return (
    (shippingName ?? "")
      .trim()
      .split(/\s+/)[0]
      ?.slice(0, maxReviewAuthorNameLength) ?? ""
  );
}

/** Lists the average rating and count of visible reviews for a store's products, keyed by product ID. */
export async function listProductRatings(
  db: Database,
  storeId: string,
  productIds?: string[],
) {
  if (productIds?.length === 0) return new Map<string, ProductRating>();
  const rows = await db
    .select({
      productId: productReviews.productId,
      average: sql<string>`avg(${productReviews.rating})`,
      count: count(),
    })
    .from(productReviews)
    .where(
      and(
        eq(productReviews.storeId, storeId),
        isNull(productReviews.hiddenAt),
        productIds ? inArray(productReviews.productId, productIds) : undefined,
      ),
    )
    .groupBy(productReviews.productId);
  return new Map<string, ProductRating>(
    rows.map((row) => [
      row.productId,
      { average: Math.round(Number(row.average) * 10) / 10, count: row.count },
    ]),
  );
}

/** Lists a product's newest visible reviews. */
export async function listProductReviews(
  db: Database,
  storeId: string,
  productId: string,
  limit = storefrontReviewLimit,
) {
  return db
    .select({
      id: productReviews.id,
      rating: productReviews.rating,
      body: productReviews.body,
      authorName: productReviews.authorName,
      locale: productReviews.locale,
      createdAt: productReviews.createdAt,
    })
    .from(productReviews)
    .where(
      and(
        eq(productReviews.storeId, storeId),
        eq(productReviews.productId, productId),
        isNull(productReviews.hiddenAt),
      ),
    )
    .orderBy(desc(productReviews.createdAt), desc(productReviews.id))
    .limit(limit);
}

/** Lists the reviews already left on an order, keyed by product ID. */
export async function listOrderReviews(
  db: Database,
  storeId: string,
  orderId: string,
) {
  const rows = await db
    .select({
      productId: productReviews.productId,
      rating: productReviews.rating,
      body: productReviews.body,
      authorName: productReviews.authorName,
    })
    .from(productReviews)
    .where(
      and(
        eq(productReviews.storeId, storeId),
        eq(productReviews.orderId, orderId),
      ),
    );
  return Object.fromEntries(
    rows.map(({ productId, ...review }) => [productId, review]),
  );
}

export type CreateReviewResult =
  | { status: "created"; id: string }
  | { status: "notFound" | "notFulfilled" | "alreadyReviewed" };

/** Saves a buyer's review of a product from a fulfilled order they hold the status token for, once per product per order. */
export async function createProductReview(
  db: Database,
  storeId: string,
  statusToken: string,
  review: ParsedReview,
): Promise<CreateReviewResult> {
  const [order] = await db
    .select({ id: orders.id, status: orders.status })
    .from(orders)
    .where(
      and(eq(orders.statusToken, statusToken), eq(orders.storeId, storeId)),
    );
  if (!order) return { status: "notFound" };

  const [item] = await db
    .select({ productId: variants.productId })
    .from(orderItems)
    .innerJoin(
      variants,
      and(
        eq(variants.id, orderItems.variantId),
        eq(variants.storeId, orderItems.storeId),
      ),
    )
    .where(
      and(
        eq(orderItems.orderId, order.id),
        eq(orderItems.storeId, storeId),
        eq(variants.productId, review.productId),
      ),
    )
    .limit(1);
  if (!item) return { status: "notFound" };
  if (order.status !== "fulfilled") return { status: "notFulfilled" };

  const [created] = await db
    .insert(productReviews)
    .values({
      storeId,
      productId: item.productId,
      orderId: order.id,
      rating: review.rating,
      body: review.body,
      authorName: review.authorName,
      locale: review.locale,
    })
    .onConflictDoNothing({
      target: [productReviews.orderId, productReviews.productId],
    })
    .returning({ id: productReviews.id });
  if (!created) return { status: "alreadyReviewed" };
  return { status: "created", id: created.id };
}

export const ownerReviewLimit = 200;

function selectStoreReviews(db: Database) {
  return db
    .select({
      id: productReviews.id,
      productId: productReviews.productId,
      productName: sql<string | null>`(
        select ${productTranslations.name} from ${productTranslations}
        where ${productTranslations.productId} = ${productReviews.productId}
          and ${productTranslations.storeId} = ${productReviews.storeId}
        order by (${productTranslations.locale} = ${stores.defaultLocale}) desc, ${productTranslations.locale}
        limit 1
      )`,
      orderId: productReviews.orderId,
      rating: productReviews.rating,
      body: productReviews.body,
      authorName: productReviews.authorName,
      locale: productReviews.locale,
      hiddenAt: productReviews.hiddenAt,
      createdAt: productReviews.createdAt,
    })
    .from(productReviews)
    .innerJoin(stores, eq(stores.id, productReviews.storeId))
    .$dynamic();
}

/** Lists a store's newest reviews for its owner, hidden ones included, with product names in the store's default locale. */
export async function listStoreReviews(
  db: Database,
  storeId: string,
  limit = ownerReviewLimit,
) {
  return selectStoreReviews(db)
    .where(eq(productReviews.storeId, storeId))
    .orderBy(desc(productReviews.createdAt), desc(productReviews.id))
    .limit(limit);
}

/** Loads one of a store's reviews for its owner. */
export async function getStoreReview(
  db: Database,
  storeId: string,
  reviewId: string,
) {
  const [review] = await selectStoreReviews(db).where(
    and(eq(productReviews.storeId, storeId), eq(productReviews.id, reviewId)),
  );
  return review;
}

export type StoreReview = Awaited<ReturnType<typeof listStoreReviews>>[number];

/** Hides a review from the store, or shows it again, giving whether the store has that review. */
export async function setReviewHidden(
  db: Database,
  storeId: string,
  reviewId: string,
  isHidden: boolean,
) {
  const [row] = await db
    .update(productReviews)
    .set({
      hiddenAt: isHidden
        ? sql`coalesce(${productReviews.hiddenAt}, now())`
        : null,
    })
    .where(
      and(eq(productReviews.id, reviewId), eq(productReviews.storeId, storeId)),
    )
    .returning({ id: productReviews.id });
  return Boolean(row);
}
