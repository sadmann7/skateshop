"use server";

import {
  setGiftCardDisabled,
  updateGiftCardSettings,
} from "@skateshop/db/gift-cards";
import { revalidatePath, updateTag } from "next/cache";
import * as z from "zod";

import { cacheTags } from "@/lib/cache-tags";
import { getDb } from "@/lib/db";
import { parseGiftCardAmounts } from "@/lib/gift-cards";
import { requireStoreAccess } from "@/lib/store-access";

export interface GiftCardSettingsState {
  error?: string;
  savedAt?: number;
}

function getText(formData: FormData, name: string) {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function saveGiftCardSettingsAction(
  slug: string,
  _state: GiftCardSettingsState,
  formData: FormData,
): Promise<GiftCardSettingsState> {
  const store = await requireStoreAccess(slug, "giftCards");
  const hasGiftCards = getText(formData, "hasGiftCards") === "true";
  if (hasGiftCards && !store.stripeAccountId) {
    return { error: "Set up payments before you sell gift cards." };
  }
  const parsed = parseGiftCardAmounts(
    getText(formData, "amounts"),
    store.currency,
  );
  if ("error" in parsed) return { error: parsed.error };

  await updateGiftCardSettings(await getDb(), store.id, {
    hasGiftCards,
    amounts: parsed.amounts,
  });
  revalidatePath(`/dashboard/${slug}/gift-cards`);
  updateTag(cacheTags.store(store.id));
  return { savedAt: Date.now() };
}

export async function setGiftCardDisabledAction(
  slug: string,
  giftCardId: string,
  isDisabled: boolean,
) {
  const store = await requireStoreAccess(slug, "giftCards");
  if (!z.uuid().safeParse(giftCardId).success) return;
  await setGiftCardDisabled(await getDb(), store.id, giftCardId, isDisabled);
  revalidatePath(`/dashboard/${slug}/gift-cards`, "layout");
}
