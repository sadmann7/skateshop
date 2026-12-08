"use server";

import {
  addProductImage,
  getOwnerProduct,
  saveProduct,
} from "@skateshop/db/catalog";
import { findProductImportMatches } from "@skateshop/db/product-import";
import { revalidatePath, updateTag } from "next/cache";
import { UTApi } from "uploadthing/server";
import { z } from "zod";

import { cacheTags } from "@/lib/cache-tags";
import { getDb } from "@/lib/db";
import { copyImportImage } from "@/lib/import-images";
import { requireOwnerStore } from "@/lib/owner-store";
import {
  getProductSlugError,
  maxInventory,
  maxOptions,
  maxOptionTextLength,
  maxVariants,
} from "@/lib/product-form";
import {
  type ExistingProduct,
  type ImportIssue,
  type ImportPlan,
  maxImportBytes,
  maxImportImages,
  planProductImport,
  readProductImport,
} from "@/lib/product-import";

export type ImportPreview =
  | { error: string; fileErrors?: undefined; plans?: undefined }
  | { error?: undefined; fileErrors: ImportIssue[]; plans: ImportPlan[] };

export async function previewProductImportAction(
  slug: string,
  formData: FormData,
): Promise<ImportPreview> {
  const store = await requireOwnerStore(slug);
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    return { error: "Choose a CSV file." };
  }
  if (file.size > maxImportBytes) {
    return { error: "Keep the file to 5 MB. Split it into smaller files." };
  }

  const { products, errors } = readProductImport(
    await file.text(),
    store.currency,
  );
  const db = await getDb();
  const matches = await findProductImportMatches(
    db,
    store.id,
    products.map((product) => product.handle),
    products.flatMap((product) =>
      product.variants.flatMap((variant) => (variant.sku ? [variant.sku] : [])),
    ),
  );

  const existingById = new Map<string, ExistingProduct>();
  const productIds = [
    ...new Set([...matches.bySlug.values(), ...matches.bySku.values()]),
  ];
  for (let start = 0; start < productIds.length; start += 10) {
    const loaded = await Promise.all(
      productIds
        .slice(start, start + 10)
        .map((productId) =>
          getOwnerProduct(db, store.id, productId, store.defaultLocale),
        ),
    );
    for (const existing of loaded) {
      if (existing) existingById.set(existing.id, existing);
    }
  }

  return {
    fileErrors: errors,
    plans: planProductImport(
      products,
      matches,
      existingById,
      store.defaultLocale,
    ),
  };
}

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
            sku: z.string().trim().min(1).max(64).nullable(),
            price: z.int().min(0).max(100_000_000),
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

const importBatchSchema = z.array(planSchema).min(1).max(25);

const saveErrors: Record<string, string> = {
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
  plans: unknown,
): Promise<{ results: ImportResult[]; error?: undefined } | { error: string }> {
  const store = await requireOwnerStore(slug);
  const parsed = importBatchSchema.safeParse(plans);
  if (!parsed.success) return { error: "Check the file again and retry." };

  const db = await getDb();
  const results: ImportResult[] = [];
  for (const plan of parsed.data) {
    const saved = await saveProduct(db, store.id, plan.productId, {
      ...plan.input,
      locale: store.defaultLocale,
    }).catch(() => ({ error: "failed" as const }));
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
    const images = await Promise.all(plan.images.map(copyImportImage));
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
