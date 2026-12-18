"use server";

import {
  deletePage,
  savePage,
  setPageVisibility,
} from "@skateshop/db/navigation";
import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";

import { cacheTags } from "@/lib/cache-tags";
import { getDb } from "@/lib/db";
import {
  type PageFormErrors,
  pageTranslationField,
  parsePageForm,
  storePageKindLabels,
} from "@/lib/page-form";
import { isProductId } from "@/lib/product-id";
import { requireStoreAccess } from "@/lib/store-access";
import { getUploadImageOrigin } from "@/lib/upload-origin";

export interface PageFormState {
  errors?: PageFormErrors;
  savedAt?: number;
  createdId?: string;
}

export async function savePageAction(
  storeSlug: string,
  pageId: string | null,
  _previous: PageFormState,
  formData: FormData,
): Promise<PageFormState> {
  if (pageId !== null && !isProductId(pageId)) {
    return { errors: { form: "That page doesn't exist." } };
  }

  const store = await requireStoreAccess(storeSlug, "storefront");
  const locale = store.defaultLocale;
  const translationLocales = store.locales.filter(
    (item) => item !== store.defaultLocale,
  );
  const parsed = parsePageForm(formData, {
    locale,
    translationLocales,
    imageOrigin: getUploadImageOrigin(),
  });
  if (!parsed.page) return { errors: parsed.errors };

  const result = await savePage(await getDb(), store.id, pageId, parsed.page);
  if (result.error === "slug-taken") {
    const field = result.locale
      ? pageTranslationField(result.locale, "slug")
      : "slug";
    return {
      errors: { [field]: "Another page already uses this URL." },
    };
  }
  if (result.error === "kind-taken" && parsed.page.kind) {
    return {
      errors: {
        kind: `Another page is already your ${storePageKindLabels[parsed.page.kind].toLowerCase()}. Set that page to None first.`,
      },
    };
  }
  if (result.error === "footer-full") {
    return {
      errors: {
        form: "Your footer already has 4 columns. Remove a column in Navigation or uncheck “Link in footer Help”.",
      },
    };
  }
  if (result.error) {
    return {
      errors: {
        form: "This page was removed. Go back to Pages to make a new one.",
      },
    };
  }

  revalidatePath(`/dashboard/${storeSlug}/storefront`, "layout");
  updateTag(cacheTags.store(store.id));
  return {
    savedAt: Date.now(),
    ...(pageId === null ? { createdId: result.pageId } : {}),
  };
}

export async function togglePageVisibilityAction(
  storeSlug: string,
  pageId: string,
  isVisible: boolean,
) {
  if (!isProductId(pageId)) return false;
  const store = await requireStoreAccess(storeSlug, "storefront");
  const updated = await setPageVisibility(
    await getDb(),
    store.id,
    pageId,
    isVisible,
  );
  if (!updated) return false;
  revalidatePath(`/dashboard/${storeSlug}/storefront`, "layout");
  updateTag(cacheTags.store(store.id));
  return true;
}

export async function deletePageAction(storeSlug: string, pageId: string) {
  if (!isProductId(pageId)) return;
  const store = await requireStoreAccess(storeSlug, "storefront");
  await deletePage(await getDb(), store.id, pageId);
  revalidatePath(`/dashboard/${storeSlug}/storefront`, "layout");
  updateTag(cacheTags.store(store.id));
  redirect(`/dashboard/${storeSlug}/storefront/pages`);
}
