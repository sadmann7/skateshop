"use server";

import { updateStoreTax } from "@skateshop/db/dashboard";
import { revalidatePath } from "next/cache";

import { getDb } from "@/lib/db";
import { requireOwnerStore } from "@/lib/owner-store";
import { loadStripeTaxStatus } from "@/lib/stripe-tax";
import { isTaxCode } from "@/lib/tax";

export interface TaxSettingsState {
  error?: string;
  savedAt?: number;
}

export async function updateTaxSettingsAction(
  slug: string,
  _state: TaxSettingsState,
  formData: FormData,
): Promise<TaxSettingsState> {
  const store = await requireOwnerStore(slug);
  const isTaxEnabled = formData.get("isTaxEnabled") === "true";
  const taxCode = formData.get("taxCode");
  if (!isTaxCode(taxCode)) return { error: "Pick what your store sells." };

  if (isTaxEnabled && !store.isTaxEnabled) {
    if (!store.stripeAccountId) {
      return { error: "Set up payments before turning on tax." };
    }
    const status = await loadStripeTaxStatus(store.stripeAccountId);
    if (status === "unknown") {
      return { error: "Couldn't reach Stripe. Try again in a moment." };
    }
    if (status !== "ready") {
      return { error: "Finish setting up Stripe Tax before turning it on." };
    }
  }

  const isSaved = await updateStoreTax(await getDb(), store.id, store.ownerId, {
    isTaxEnabled,
    taxCode,
  });
  if (!isSaved) {
    return {
      error:
        "This store changed or was archived. Reload the page and try again.",
    };
  }

  revalidatePath(`/dashboard/${slug}/settings`);
  return { savedAt: Date.now() };
}
