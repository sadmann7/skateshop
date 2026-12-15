"use server";

import { setReviewHidden } from "@skateshop/db/reviews";
import { revalidatePath, updateTag } from "next/cache";

import { cacheTags } from "@/lib/cache-tags";
import { getDb } from "@/lib/db";
import { requireOwnerStore } from "@/lib/owner-store";
import { isProductId } from "@/lib/product-id";

export async function setReviewHiddenAction(
  storeSlug: string,
  reviewId: string,
  isHidden: boolean,
) {
  if (!isProductId(reviewId)) return;
  const store = await requireOwnerStore(storeSlug);
  const db = await getDb();
  if (!(await setReviewHidden(db, store.id, reviewId, isHidden))) return;
  revalidatePath(`/dashboard/${storeSlug}/reviews`, "layout");
  updateTag(cacheTags.store(store.id));
}
