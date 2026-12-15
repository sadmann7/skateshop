"use server";

import { consumeRateLimit } from "@skateshop/db/rate-limits";
import {
  createProductReview,
  parseReviewInput,
  type ReviewInputError,
} from "@skateshop/db/reviews";
import { updateTag } from "next/cache";
import { headers } from "next/headers";

import { resolveActionStorefront } from "@/lib/action-storefront";
import { cacheTags } from "@/lib/cache-tags";
import { getDb } from "@/lib/db";
import { isProductId } from "@/lib/product-id";
import { getClientIp, reviewLimit } from "@/lib/rate-limit";

export type ReviewFormError =
  | ReviewInputError
  | "busy"
  | "notFulfilled"
  | "alreadyReviewed"
  | "unavailable"
  | "network";

export type ReviewFormState =
  | { status: "posted" }
  | { error: ReviewFormError; at: number }
  | null;

function getField(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function postReview(
  _state: ReviewFormState,
  formData: FormData,
): Promise<ReviewFormState> {
  const at = Date.now();
  const productId = getField(formData, "productId").toLowerCase();
  if (!isProductId(productId)) return { error: "unavailable", at };

  const resolved = await resolveActionStorefront(
    getField(formData, "slug"),
    getField(formData, "locale"),
  );
  if (!resolved) return { error: "unavailable", at };
  const { store, locale } = resolved.storefront;

  const parsed = parseReviewInput({
    productId,
    rating: Number(getField(formData, "rating")),
    authorName: getField(formData, "authorName"),
    body: getField(formData, "body"),
    locale,
  });
  if ("error" in parsed) return { error: parsed.error, at };

  const db = await getDb();
  const rateLimit = await consumeRateLimit(
    db,
    `review:${store.id}:${getClientIp(await headers())}`,
    reviewLimit,
  );
  if (!rateLimit.isAllowed) return { error: "busy", at };

  const result = await createProductReview(
    db,
    store.id,
    getField(formData, "token"),
    parsed.review,
  );
  if (result.status === "notFound") return { error: "unavailable", at };
  if (result.status !== "created") return { error: result.status, at };

  updateTag(cacheTags.store(store.id));
  return { status: "posted" };
}
