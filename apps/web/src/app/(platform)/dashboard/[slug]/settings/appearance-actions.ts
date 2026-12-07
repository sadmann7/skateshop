"use server";

import {
  removeStoreCoverImage,
  removeStoreLogo,
  updateStoreAppearance,
} from "@skateshop/db/dashboard";
import { revalidatePath, updateTag } from "next/cache";
import { after } from "next/server";
import { UTApi } from "uploadthing/server";

import { cacheTags } from "@/lib/cache-tags";
import { getDb } from "@/lib/db";
import { isLocale } from "@/lib/locales";
import { requireOwnerStore } from "@/lib/owner-store";
import {
  cleanLocalizedTextMap,
  maxCoverHeadlineLength,
  maxCoverTaglineLength,
  resolveAccentContrast,
} from "@/lib/store-branding";

export interface AppearanceSaveResult {
  error?: string;
  savedAt?: number;
}

function revalidateStore(slug: string, storeId: string) {
  revalidatePath(`/dashboard/${slug}/settings`);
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

export async function saveStoreAppearanceAction(
  slug: string,
  input: {
    accentColor: string | null;
    coverMode: "accent" | "photo";
    coverHeadline: Record<string, string>;
    coverTagline: Record<string, string>;
  },
): Promise<AppearanceSaveResult> {
  const store = await requireOwnerStore(slug);
  const rawColor = input.accentColor?.trim() ?? "";

  let normalizedColor: string | null = null;
  if (rawColor) {
    const contrast = resolveAccentContrast(rawColor);
    if (!contrast) {
      return { error: "Enter a 6-digit hex color such as #FFC800." };
    }
    if (!contrast.isAccessible) {
      return {
        error: contrast.suggestion
          ? `That color needs at least 4.5:1 contrast. Try ${contrast.suggestion}.`
          : "That color needs at least 4.5:1 contrast with black or white text.",
      };
    }
    normalizedColor = contrast.hex;
  }

  const allowedLocales = store.locales.filter(isLocale);
  const coverHeadline = cleanLocalizedTextMap(
    input.coverHeadline,
    allowedLocales,
    maxCoverHeadlineLength,
  );
  const coverTagline = cleanLocalizedTextMap(
    input.coverTagline,
    allowedLocales,
    maxCoverTaglineLength,
  );

  const db = await getDb();
  const isSaved = await updateStoreAppearance(db, store.id, {
    accentColor: normalizedColor,
    coverHeadline,
    coverTagline,
  });
  if (!isSaved) {
    return { error: "This store changed or was removed. Reload the page." };
  }

  if (input.coverMode === "accent" && store.coverImage) {
    const removedKey = await removeStoreCoverImage(db, store.id);
    scheduleFileDelete(removedKey);
  }

  revalidateStore(slug, store.id);
  return { savedAt: Date.now() };
}

export async function removeStoreLogoAction(slug: string) {
  const store = await requireOwnerStore(slug);
  const removedKey = await removeStoreLogo(await getDb(), store.id);
  scheduleFileDelete(removedKey);
  revalidateStore(slug, store.id);
  return true;
}

export async function removeStoreCoverAction(slug: string) {
  const store = await requireOwnerStore(slug);
  const removedKey = await removeStoreCoverImage(await getDb(), store.id);
  scheduleFileDelete(removedKey);
  revalidateStore(slug, store.id);
  return true;
}
