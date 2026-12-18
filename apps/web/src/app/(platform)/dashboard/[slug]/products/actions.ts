"use server";

import {
  placeProductImagesLast,
  removeProductImage,
  reorderProductImages,
  saveProduct,
  setProductArchived,
  setProductImageAlt,
} from "@skateshop/db/catalog";
import { revalidatePath, updateTag } from "next/cache";
import { after } from "next/server";
import { UTApi } from "uploadthing/server";

import { cacheTags } from "@/lib/cache-tags";
import { getDb } from "@/lib/db";
import { isLocale } from "@/lib/locales";
import {
  parseProductForm,
  type ProductFormErrors,
  translationField,
} from "@/lib/product-form";
import { isProductId } from "@/lib/product-id";
import { maxImageAltLength } from "@/lib/product-images";
import { requireStoreAccess } from "@/lib/store-access";
import { scheduleWebhookDelivery } from "@/lib/webhook-delivery";

export interface ProductFormState {
  errors?: ProductFormErrors;
  savedAt?: number;
  createdId?: string;
  variants?: { id: string; inventory: number }[];
  options?: { id: string; valueIds: string[] }[];
}

const saveErrors = {
  "not-found": {
    form: "This product changed or was removed. Reload the page and try again.",
  },
  "slug-taken": {
    slug: "Another product in this store already uses this URL.",
  },
  "sku-taken": {
    variants: "Another product in this store already uses one of these SKUs.",
  },
  "stock-changed": {
    variants:
      "Stock changed while you were editing, so lowering it would go below zero. Reload the page to see the current stock.",
  },
  "variant-ordered": {
    variants:
      "A variant that has been ordered can't be removed. Set its stock to 0 instead.",
  },
} satisfies Record<string, ProductFormErrors>;

export async function saveProductAction(
  slug: string,
  productId: string | null,
  _state: ProductFormState,
  formData: FormData,
): Promise<ProductFormState> {
  const store = await requireStoreAccess(slug, "products");
  if (productId !== null && !isProductId(productId)) {
    return { errors: saveErrors["not-found"] };
  }

  if (formData.get("defaultLocale") !== store.defaultLocale) {
    return {
      errors: {
        form: "The store's default language changed. Reload the page and try again.",
      },
    };
  }

  const { product, errors } = parseProductForm(formData, {
    currency: store.currency,
    locale: store.defaultLocale,
    translationLocales: store.locales.filter(isLocale),
  });
  if (!product) return { errors };

  const result = await saveProduct(await getDb(), store.id, productId, product);
  if (result.error === "slug-taken" && result.locale) {
    return {
      errors: {
        [translationField(result.locale, "slug")]:
          saveErrors["slug-taken"].slug,
      },
    };
  }
  if (result.error) return { errors: saveErrors[result.error] };

  scheduleWebhookDelivery();
  revalidatePath(`/dashboard/${slug}`, "layout");
  updateTag(cacheTags.store(store.id));
  if (!productId) return { createdId: result.productId };
  return {
    savedAt: Date.now(),
    variants: result.variants,
    options: result.options,
  };
}

export async function setProductArchivedAction(
  slug: string,
  productId: string,
  isArchived: boolean,
) {
  const store = await requireStoreAccess(slug, "products");
  if (!isProductId(productId)) return;

  await setProductArchived(await getDb(), store.id, productId, isArchived);
  scheduleWebhookDelivery();
  revalidatePath(`/dashboard/${slug}`, "layout");
  updateTag(cacheTags.store(store.id));
}

export async function setProductImageAltAction(
  slug: string,
  productId: string,
  imageId: string,
  alt: string,
) {
  const store = await requireStoreAccess(slug, "products");
  if (!isProductId(productId) || !isProductId(imageId)) return false;
  const text = typeof alt === "string" ? alt.trim() : "";
  if (text.length > maxImageAltLength) return false;

  const isSaved = await setProductImageAlt(
    await getDb(),
    store.id,
    productId,
    imageId,
    text,
  );
  revalidatePath(`/dashboard/${slug}/products`, "layout");
  updateTag(cacheTags.store(store.id));
  return isSaved;
}

export async function reorderProductImagesAction(
  slug: string,
  productId: string,
  imageIds: string[],
) {
  const store = await requireStoreAccess(slug, "products");
  if (
    !isProductId(productId) ||
    !Array.isArray(imageIds) ||
    !imageIds.every((id) => typeof id === "string" && isProductId(id))
  ) {
    return false;
  }

  const isSaved = await reorderProductImages(
    await getDb(),
    store.id,
    productId,
    imageIds,
  );
  revalidatePath(`/dashboard/${slug}/products`, "layout");
  updateTag(cacheTags.store(store.id));
  return isSaved;
}

export async function placeUploadedImagesAction(
  slug: string,
  productId: string,
  imageIds: string[],
) {
  const store = await requireStoreAccess(slug, "products");
  if (
    !isProductId(productId) ||
    !Array.isArray(imageIds) ||
    !imageIds.every((id) => typeof id === "string" && isProductId(id))
  ) {
    return false;
  }

  const isSaved = await placeProductImagesLast(
    await getDb(),
    store.id,
    productId,
    imageIds,
  );
  revalidatePath(`/dashboard/${slug}/products`, "layout");
  updateTag(cacheTags.store(store.id));
  return isSaved;
}

export async function removeProductImageAction(
  slug: string,
  productId: string,
  imageId: string,
) {
  const store = await requireStoreAccess(slug, "products");
  if (!isProductId(productId) || !isProductId(imageId)) return false;

  const key = await removeProductImage(
    await getDb(),
    store.id,
    productId,
    imageId,
  );
  if (key) {
    after(async () => {
      await new UTApi().deleteFiles(key);
    });
  }
  revalidatePath(`/dashboard/${slug}/products`, "layout");
  updateTag(cacheTags.store(store.id));
  return key !== null;
}
