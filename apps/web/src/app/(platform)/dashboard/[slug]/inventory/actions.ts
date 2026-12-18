"use server";

import {
  type InventoryChangeResult,
  type ProductStatusResult,
  saveInventory,
  saveProductStatuses,
} from "@skateshop/db/inventory";
import { revalidatePath, updateTag } from "next/cache";
import * as z from "zod";

import { cacheTags } from "@/lib/cache-tags";
import { maxInventory, maxPrice, maxSkuLength } from "@/lib/catalog-limits";
import { getDb } from "@/lib/db";
import { requireStoreAccess } from "@/lib/store-access";
import { scheduleWebhookDelivery } from "@/lib/webhook-delivery";

const stock = z.number().int().min(0).max(maxInventory);

const changesSchema = z
  .object({
    variants: z
      .array(
        z.object({
          variantId: z.uuid(),
          sku: z.string().trim().min(1).max(maxSkuLength).nullable().optional(),
          price: z.number().int().min(0).max(maxPrice).optional(),
          inventory: z.object({ loaded: stock, value: stock }).optional(),
        }),
      )
      .max(5000),
    products: z
      .array(
        z.object({
          productId: z.uuid(),
          status: z.enum(["active", "draft"]),
        }),
      )
      .max(5000)
      .refine(
        (products) =>
          new Set(products.map((product) => product.productId)).size ===
          products.length,
      ),
  })
  .refine((changes) => changes.variants.length + changes.products.length > 0);

export type SaveInventoryResult =
  | {
      results: InventoryChangeResult[];
      statusResults: ProductStatusResult[];
      error?: undefined;
    }
  | { results?: undefined; statusResults?: undefined; error: string };

export async function saveInventoryAction(
  slug: string,
  changes: unknown,
): Promise<SaveInventoryResult> {
  const store = await requireStoreAccess(slug, "inventory");
  const parsed = changesSchema.safeParse(changes);
  if (!parsed.success) {
    return { error: "Some changes couldn't be read. Reload and try again." };
  }

  const db = await getDb();
  const { results, statusResults } = await db.transaction(async (tx) => ({
    statusResults: await saveProductStatuses(
      tx,
      store.id,
      parsed.data.products,
    ),
    results: await saveInventory(tx, store.id, parsed.data.variants),
  }));
  if ([...results, ...statusResults].some((result) => !result.error)) {
    scheduleWebhookDelivery();
    revalidatePath(`/dashboard/${slug}`, "layout");
    updateTag(cacheTags.store(store.id));
  }
  return { results, statusResults };
}
