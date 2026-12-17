"use server";

import {
  addStarterPolicyPages,
  storePolicyKinds,
} from "@skateshop/db/policies";
import { revalidatePath } from "next/cache";

import { getDb } from "@/lib/db";
import { getOwnerEmail, getStarterPolicyDrafts } from "@/lib/policy-drafts";
import { requireStoreAccess } from "@/lib/store-access";

export interface StarterPolicyState {
  error?: string;
  savedAt?: number;
}

export async function addStarterPolicyAction(
  slug: string,
  _previous: StarterPolicyState,
  formData: FormData,
): Promise<StarterPolicyState> {
  const store = await requireStoreAccess(slug, "settings");
  const kind = storePolicyKinds.find((item) => item === formData.get("kind"));
  if (!kind) return { error: "Choose a policy from the list." };

  const drafts = getStarterPolicyDrafts([kind], {
    locale: store.defaultLocale,
    storeName: store.name,
    ownerEmail: await getOwnerEmail(store.ownerId),
  });
  const added = await addStarterPolicyPages(
    await getDb(),
    store.id,
    store.defaultLocale,
    drafts,
  );

  revalidatePath(`/dashboard/${slug}`, "layout");
  return added.length > 0 ? { savedAt: Date.now() } : {};
}
