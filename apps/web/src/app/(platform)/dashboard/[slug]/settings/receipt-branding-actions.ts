"use server";

import { revalidatePath } from "next/cache";

import { requireStoreAccess } from "@/lib/store-access";
import {
  copyReceiptBranding,
  loadReceiptBrandingStatus,
} from "@/lib/stripe-branding";

export interface ReceiptBrandingState {
  error?: string;
  savedAt?: number;
}

export async function copyReceiptBrandingAction(
  slug: string,
): Promise<ReceiptBrandingState> {
  const store = await requireStoreAccess(slug, "settings");
  const branding = await loadReceiptBrandingStatus(store);
  if (branding.status === "unknown") {
    return { error: "Couldn't reach Stripe. Try again in a moment." };
  }
  if (branding.status !== "ready" || !store.stripeAccountId) {
    revalidatePath(`/dashboard/${slug}/settings`, "layout");
    return { error: "Nothing to copy. Reload the page to see why." };
  }

  try {
    await copyReceiptBranding(store.stripeAccountId, branding.copy);
  } catch (error) {
    console.error("Could not copy a store's branding to Stripe", error);
    return { error: "Stripe didn't take the branding. Try again in a moment." };
  }

  revalidatePath(`/dashboard/${slug}/settings`, "layout");
  return { savedAt: Date.now() };
}
