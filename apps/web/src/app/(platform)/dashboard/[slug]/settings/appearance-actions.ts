"use server";

import { removeStoreLogo } from "@skateshop/db/dashboard";
import { revalidatePath, updateTag } from "next/cache";
import { after } from "next/server";
import { UTApi } from "uploadthing/server";

import { cacheTags } from "@/lib/cache-tags";
import { getDb } from "@/lib/db";
import { requireStoreAccess } from "@/lib/store-access";

function revalidateStore(slug: string, storeId: string) {
  revalidatePath(`/dashboard/${slug}/settings`, "layout");
  updateTag(cacheTags.store(storeId));
}

function scheduleFileDelete(key: string | null) {
  if (!key) return;
  after(async () => {
    try {
      await new UTApi().deleteFiles(key);
    } catch {
      // Storage cleanup runs after the database change has succeeded.
    }
  });
}

export async function removeStoreLogoAction(slug: string) {
  const store = await requireStoreAccess(slug, "settings");
  const removedKey = await removeStoreLogo(await getDb(), store.id);
  scheduleFileDelete(removedKey);
  revalidateStore(slug, store.id);
  return true;
}
