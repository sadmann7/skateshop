"use server";

import {
  listOwnerStoreSections,
  type OwnerStoreSection,
  saveStoreSections,
  saveStoreSectionsInputSchema,
} from "@skateshop/db/sections";
import { revalidatePath, updateTag } from "next/cache";
import { after } from "next/server";
import { UTApi } from "uploadthing/server";

import { cacheTags } from "@/lib/cache-tags";
import { getDb } from "@/lib/db";
import {
  getSectionImageProofKey,
  verifySectionImageUpload,
} from "@/lib/section-image-proof";
import { requireStoreAccess } from "@/lib/store-access";

export interface PublishHomeSectionsResult {
  sections?: OwnerStoreSection[];
  error?: string;
}

function scheduleFileDeletes(keys: string[]) {
  if (keys.length === 0) return;
  after(async () => {
    try {
      await new UTApi().deleteFiles(keys);
    } catch {
      // Storage cleanup runs after the database change has succeeded.
    }
  });
}

function getSectionImagePair(section: OwnerStoreSection) {
  if (section.kind !== "cover" && section.kind !== "image_with_text") {
    return null;
  }
  const { imageUrl, imageKey } = section.settings;
  if (!imageUrl && !imageKey) return null;
  return { imageUrl, imageKey };
}

function buildStoredImageSet(
  store: { coverImage: string | null; coverImageKey: string | null },
  sections: OwnerStoreSection[],
) {
  const pairs = new Set<string>();
  if (store.coverImage || store.coverImageKey) {
    pairs.add(
      getSectionImageProofKey(
        store.coverImage ?? "",
        store.coverImageKey ?? "",
      ),
    );
  }
  for (const section of sections) {
    const pair = getSectionImagePair(section);
    if (pair) {
      pairs.add(
        getSectionImageProofKey(pair.imageUrl ?? "", pair.imageKey ?? ""),
      );
    }
  }
  return pairs;
}

export async function publishHomeSectionsAction(
  slug: string,
  input: OwnerStoreSection[],
  imageProofs: Record<string, string> = {},
): Promise<PublishHomeSectionsResult> {
  const store = await requireStoreAccess(slug, "storefront");
  const parsed = saveStoreSectionsInputSchema.safeParse(input);
  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message ??
        "Check the section fields and try again.",
    };
  }

  const db = await getDb();
  const existingSections = await listOwnerStoreSections(db, store);
  const storedImages = buildStoredImageSet(store, existingSections);

  for (const section of parsed.data) {
    const pair = getSectionImagePair(section);
    if (!pair) continue;
    const key = getSectionImageProofKey(
      pair.imageUrl ?? "",
      pair.imageKey ?? "",
    );
    if (storedImages.has(key)) continue;
    if (
      !pair.imageUrl ||
      !pair.imageKey ||
      !verifySectionImageUpload(
        store.id,
        pair.imageUrl,
        pair.imageKey,
        imageProofs[key],
      )
    ) {
      return {
        error:
          "One of the section images couldn't be verified. Upload it again.",
      };
    }
  }

  const saved = await saveStoreSections(db, store.id, parsed.data);
  if (!saved) {
    return { error: "This store changed or was removed. Reload the page." };
  }

  scheduleFileDeletes(saved.removedImageKeys);
  revalidatePath(`/dashboard/${slug}/storefront/home`);
  revalidatePath(`/dashboard/${slug}/settings`, "layout");
  updateTag(cacheTags.store(store.id));
  return { sections: saved.sections };
}
