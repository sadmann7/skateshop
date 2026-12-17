"use server";

import { addProductImage } from "@skateshop/db/catalog";
import { saveImportedProduct } from "@skateshop/db/product-import";
import { revalidatePath, updateTag } from "next/cache";
import { UTApi } from "uploadthing/server";
import { z } from "zod";

import { cacheTags } from "@/lib/cache-tags";
import { maxInventory, maxPrice, maxSkuLength } from "@/lib/catalog-limits";
import { getDb } from "@/lib/db";
import { copyImportImage } from "@/lib/import-images";
import {
  getProductSlugError,
  maxOptions,
  maxOptionTextLength,
  maxVariants,
  searchDescriptionLength,
  searchTitleLength,
} from "@/lib/product-form";
import { maxImportImages } from "@/lib/product-import";
import { requireStoreAccess } from "@/lib/store-access";

const optionText = z.string().trim().min(1).max(maxOptionTextLength);

const planSchema = z.object({
  handle: z.string(),
  productId: z.uuid().nullable(),
  images: z.array(z.url({ protocol: /^https$/ })).max(maxImportImages),
  input: z
    .object({
      status: z.enum(["draft", "active", "archived"]),
      name: z.string().trim().min(1).max(120),
      description: z.string().max(5000).nullable(),
      seoTitle: z.string().max(searchTitleLength.max).nullable().optional(),
      seoDescription: z
        .string()
        .max(searchDescriptionLength.max)
        .nullable()
        .optional(),
      slug: z.string().refine((slug) => getProductSlugError(slug) === null),
      options: z
        .array(
          z.object({
            id: z.uuid().optional(),
            name: optionText,
            values: z
              .array(z.object({ id: z.uuid().optional(), value: optionText }))
              .min(1)
              .max(maxVariants),
          }),
        )
        .max(maxOptions),
      variants: z
        .array(
          z.object({
            id: z.uuid().optional(),
            name: z.string().trim().min(1).max(200),
            sku: z.string().trim().min(1).max(maxSkuLength).nullable(),
            price: z.int().min(0).max(maxPrice),
            inventory: z.int().min(0).max(maxInventory),
            loadedInventory: z.int().min(0).max(maxInventory).optional(),
            optionValues: z.array(z.int().min(0).max(maxVariants)).optional(),
          }),
        )
        .min(1)
        .max(maxVariants),
    })
    .refine(({ options, variants }) =>
      variants.every((variant) =>
        options.length === 0
          ? variant.optionValues === undefined
          : variant.optionValues?.length === options.length &&
            variant.optionValues.every(
              (index, optionIndex) =>
                index < (options[optionIndex]?.values.length ?? 0),
            ),
      ),
    ),
});

const importBatchSchema = z.object({
  fileHash: z.string().regex(/^[\da-f]{64}$/),
  plans: z.array(planSchema).min(1).max(3),
});

const imageTimeoutMs = 45_000;

const saveErrors: Record<string, string> = {
  "already-imported": "An import of this file already saved this product.",
  "not-found": "This product changed or was removed. Check the file again.",
  "slug-taken": "Another product already uses this handle.",
  "sku-taken": "Another product already uses one of these SKUs.",
  "stock-changed":
    "Stock sold since the check, so lowering it would go below zero. Check the file again.",
  "variant-ordered":
    "A variant that has been ordered can't be removed. Keep it in the file.",
};

async function deleteUploadedImage(key: string) {
  try {
    await new UTApi().deleteFiles(key);
  } catch {
    // A leftover upload costs storage only, so it shouldn't fail the import.
  }
}

export interface ImportResult {
  handle: string;
  productId: string | null;
  error: string | null;
  failedImages: number;
}

export async function importProductsAction(
  slug: string,
  batch: unknown,
): Promise<{ results: ImportResult[]; error?: undefined } | { error: string }> {
  const store = await requireStoreAccess(slug, "products");
  const parsed = importBatchSchema.safeParse(batch);
  if (!parsed.success) return { error: "Check the file again and retry." };

  const db = await getDb();
  const results: ImportResult[] = [];
  for (const plan of parsed.data.plans) {
    const saved = await saveImportedProduct(
      db,
      store.id,
      {
        fileHash: parsed.data.fileHash,
        handle: plan.handle,
        productId: plan.productId,
      },
      { ...plan.input, locale: store.defaultLocale },
    ).catch(() => ({ error: "failed" as const }));
    if (saved.error) {
      results.push({
        handle: plan.handle,
        productId: plan.productId,
        error:
          saveErrors[saved.error] ?? "Couldn't save this product. Try again.",
        failedImages: 0,
      });
      continue;
    }

    let failedImages = 0;
    const signal = AbortSignal.timeout(imageTimeoutMs);
    const images = await Promise.all(
      plan.images.map((url) => copyImportImage(url, signal)),
    );
    for (const image of images) {
      const added = image
        ? await addProductImage(db, store.id, saved.productId, image)
        : null;
      if (image && added?.error) await deleteUploadedImage(image.key);
      if (!added || added.error) failedImages += 1;
    }
    results.push({
      handle: plan.handle,
      productId: saved.productId,
      error: null,
      failedImages,
    });
  }

  if (results.some((result) => result.error === null)) {
    revalidatePath(`/dashboard/${slug}`, "layout");
    updateTag(cacheTags.store(store.id));
  }
  return { results };
}
