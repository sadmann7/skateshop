"use server";

import {
  addStarterPolicyPages,
  storePolicyKinds,
} from "@skateshop/db/policies";
import { revalidatePath } from "next/cache";

import { getDb } from "@/lib/db";
import { requireOwnerStore } from "@/lib/owner-store";
import { getStarterPolicyDrafts } from "@/lib/policy-drafts";
import { getSignedInUserEmail } from "@/lib/users";

export interface StarterPolicyState {
  error?: string;
  savedAt?: number;
}

export async function addStarterPolicyAction(
  slug: string,
  _previous: StarterPolicyState,
  formData: FormData,
): Promise<StarterPolicyState> {
  const store = await requireOwnerStore(slug);
  const kind = storePolicyKinds.find((item) => item === formData.get("kind"));
  if (!kind) return { error: "Choose a policy from the list." };

  const drafts = getStarterPolicyDrafts([kind], {
    locale: store.defaultLocale,
    storeName: store.name,
    ownerEmail: await getSignedInUserEmail(store.ownerId),
  });
  await addStarterPolicyPages(
    await getDb(),
    store.id,
    store.defaultLocale,
    drafts,
  );

  revalidatePath(`/dashboard/${slug}`, "layout");
  return { savedAt: Date.now() };
}
