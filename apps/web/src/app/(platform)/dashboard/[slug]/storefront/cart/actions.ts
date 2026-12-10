"use server";

import { updateStoreCartBehavior } from "@skateshop/db/dashboard";
import { revalidatePath, updateTag } from "next/cache";

import { cacheTags } from "@/lib/cache-tags";
import { getDb } from "@/lib/db";
import { requireOwnerStore } from "@/lib/owner-store";

const cartBehaviors = ["sheet", "count"] as const;

export type CartBehavior = (typeof cartBehaviors)[number];

export async function updateCartBehaviorAction(
  slug: string,
  cartBehavior: CartBehavior,
): Promise<{ error?: string }> {
  if (!cartBehaviors.includes(cartBehavior)) {
    return { error: "Pick one of the options." };
  }
  const store = await requireOwnerStore(slug);
  const db = await getDb();
  const isUpdated = await updateStoreCartBehavior(db, store.id, cartBehavior);
  if (!isUpdated) {
    return {
      error:
        "This store changed or was archived. Reload the page and try again.",
    };
  }
  revalidatePath(`/dashboard/${slug}/storefront/cart`);
  updateTag(cacheTags.store(store.id));
  return {};
}
