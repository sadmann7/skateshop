"use server";

import {
  addCollectionProduct,
  deleteCollection,
  removeCollectionProduct,
  reorderCollectionProducts,
  reorderCollections,
  saveCollection,
} from "@skateshop/db/collections";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";

import { cacheTags } from "@/lib/cache-tags";
import {
  type CollectionFormErrors,
  collectionTranslationField,
  parseCollectionForm,
} from "@/lib/collection-form";
import { getDb } from "@/lib/db";
import { isLocale } from "@/lib/locales";
import { isProductId } from "@/lib/product-id";
import { requireStoreAccess } from "@/lib/store-access";

export interface CollectionFormState {
  errors?: CollectionFormErrors;
  savedAt?: number;
  createdId?: string;
}

const slugTaken = "Another collection in this store already uses this URL.";

function isIdList(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= 500 &&
    value.every((id) => typeof id === "string" && isProductId(id))
  );
}

function refresh(slug: string, storeId: string) {
  revalidatePath(`/dashboard/${slug}`, "layout");
  updateTag(cacheTags.store(storeId));
}

export async function saveCollectionAction(
  slug: string,
  collectionId: string | null,
  _state: CollectionFormState,
  formData: FormData,
): Promise<CollectionFormState> {
  const store = await requireStoreAccess(slug, "collections");
  if (collectionId !== null && !isProductId(collectionId)) {
    return { errors: { form: "This collection was removed." } };
  }
  if (formData.get("defaultLocale") !== store.defaultLocale) {
    return {
      errors: {
        form: "The store's default language changed. Reload the page and try again.",
      },
    };
  }

  const { collection, errors } = parseCollectionForm(formData, {
    locale: store.defaultLocale,
    translationLocales: store.locales.filter(isLocale),
  });
  if (!collection) return { errors };

  const result = await saveCollection(
    await getDb(),
    store.id,
    collectionId,
    collection,
  );
  if (result.error === "slug-taken") {
    return {
      errors: {
        [result.locale
          ? collectionTranslationField(result.locale, "slug")
          : "slug"]: slugTaken,
      },
    };
  }
  if (result.error) {
    return {
      errors: {
        form: "This collection changed or was removed. Reload the page and try again.",
      },
    };
  }

  refresh(slug, store.id);
  if (!collectionId) return { createdId: result.collectionId };
  return { savedAt: Date.now() };
}

export async function deleteCollectionAction(
  slug: string,
  collectionId: string,
) {
  const store = await requireStoreAccess(slug, "collections");
  if (isProductId(collectionId)) {
    await deleteCollection(await getDb(), store.id, collectionId);
    refresh(slug, store.id);
  }
  redirect(`/dashboard/${slug}/collections`);
}

export async function reorderCollectionsAction(
  slug: string,
  collectionIds: string[],
) {
  const store = await requireStoreAccess(slug, "collections");
  if (!isIdList(collectionIds)) return false;

  const isSaved = await reorderCollections(
    await getDb(),
    store.id,
    collectionIds,
  );
  refresh(slug, store.id);
  return isSaved;
}

export async function addCollectionProductAction(
  slug: string,
  collectionId: string,
  productId: string,
) {
  const store = await requireStoreAccess(slug, "collections");
  if (!isProductId(collectionId) || !isProductId(productId)) return false;

  const isSaved = await addCollectionProduct(
    await getDb(),
    store.id,
    collectionId,
    productId,
  );
  refresh(slug, store.id);
  return isSaved;
}

export async function removeCollectionProductAction(
  slug: string,
  collectionId: string,
  productId: string,
) {
  const store = await requireStoreAccess(slug, "collections");
  if (!isProductId(collectionId) || !isProductId(productId)) return false;

  const isRemoved = await removeCollectionProduct(
    await getDb(),
    store.id,
    collectionId,
    productId,
  );
  refresh(slug, store.id);
  return isRemoved;
}

export async function reorderCollectionProductsAction(
  slug: string,
  collectionId: string,
  productIds: string[],
) {
  const store = await requireStoreAccess(slug, "collections");
  if (!isProductId(collectionId) || !isIdList(productIds)) return false;

  const isSaved = await reorderCollectionProducts(
    await getDb(),
    store.id,
    collectionId,
    productIds,
  );
  refresh(slug, store.id);
  return isSaved;
}
