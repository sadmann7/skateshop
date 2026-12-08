"use server";

import {
  type InventoryChangeResult,
  saveInventory,
} from "@skateshop/db/inventory";
import { revalidatePath, updateTag } from "next/cache";
import * as z from "zod";

import { cacheTags } from "@/lib/cache-tags";
import { getDb } from "@/lib/db";
import { maxInventory, maxSkuLength } from "@/lib/inventory-grid";
import { requireOwnerStore } from "@/lib/owner-store";

const maxPrice = 100_000_000;
const stock = z.number().int().min(0).max(maxInventory);

const changesSchema = z
  .array(
    z.object({
      variantId: z.uuid(),
      sku: z.string().trim().min(1).max(maxSkuLength).nullable().optional(),
      price: z.number().int().min(0).max(maxPrice).optional(),
      inventory: z.object({ loaded: stock, value: stock }).optional(),
    }),
  )
  .min(1)
  .max(5000);

export type SaveInventoryResult =
  | { results: InventoryChangeResult[]; error?: undefined }
  | { results?: undefined; error: string };

export async function saveInventoryAction(
  slug: string,
  changes: unknown,
): Promise<SaveInventoryResult> {
  const store = await requireOwnerStore(slug);
  const parsed = changesSchema.safeParse(changes);
  if (!parsed.success) {
    return { error: "Some changes couldn't be read. Reload and try again." };
  }

  const results = await saveInventory(await getDb(), store.id, parsed.data);
  if (results.some((result) => !result.error)) {
    revalidatePath(`/dashboard/${slug}`, "layout");
    updateTag(cacheTags.store(store.id));
  }
  return { results };
}
