"use server";

import { saveProduct, setProductArchived } from "@skateshop/db/catalog";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { getDb } from "@/lib/db";
import { requireOwnerStore } from "@/lib/owner-store";
import { parseProductForm, type ProductFormErrors } from "@/lib/product-form";
import { isProductId } from "@/lib/product-id";

export interface ProductFormState {
  errors?: ProductFormErrors;
  savedAt?: number;
  variants?: { id: string; inventory: number }[];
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
  const store = await requireOwnerStore(slug);
  if (productId !== null && !isProductId(productId)) {
    return { errors: saveErrors["not-found"] };
  }

  const { product, errors } = parseProductForm(formData, {
    currency: store.currency,
    locale: store.defaultLocale,
  });
  if (!product) return { errors };

  const result = await saveProduct(getDb(), store.id, productId, product);
  if (result.error) return { errors: saveErrors[result.error] };

  revalidatePath(`/dashboard/${slug}/products`, "layout");
  if (!productId) redirect(`/dashboard/${slug}/products/${result.productId}`);
  return { savedAt: Date.now(), variants: result.variants };
}

export async function setProductArchivedAction(
  slug: string,
  productId: string,
  isArchived: boolean,
) {
  const store = await requireOwnerStore(slug);
  if (!isProductId(productId)) return;

  await setProductArchived(getDb(), store.id, productId, isArchived);
  revalidatePath(`/dashboard/${slug}/products`, "layout");
}
