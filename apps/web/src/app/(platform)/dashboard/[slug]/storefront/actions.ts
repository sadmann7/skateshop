"use server";

import { updateStoreStyle } from "@skateshop/db/dashboard";
import { revalidatePath, updateTag } from "next/cache";

import { cacheTags } from "@/lib/cache-tags";
import { getDb } from "@/lib/db";
import { requireStoreAccess } from "@/lib/store-access";
import { getBaseColorHex, resolveAccentContrast } from "@/lib/store-branding";
import {
  isStoreAccentStrength,
  isStoreBaseColor,
  isStoreBodyFont,
  isStoreColorMode,
  isStoreHeadingFont,
  isStoreStyle,
  type StoreBaseColor,
  type StoreStyleSettings,
} from "@/lib/store-styles";

export interface StyleSaveInput extends StoreStyleSettings {
  accentColor: string | null;
  baseColor: StoreBaseColor | null;
}

export interface StyleSaveResult {
  error?: string;
  saved?: StyleSaveInput;
}

function isOptional<T>(value: unknown, guard: (value: unknown) => value is T) {
  return value === null || guard(value);
}

export async function publishStoreStyleAction(
  slug: string,
  input: StyleSaveInput,
): Promise<StyleSaveResult> {
  const store = await requireStoreAccess(slug, "storefront");

  if (
    typeof input !== "object" ||
    input === null ||
    (input.accentColor !== null && typeof input.accentColor !== "string") ||
    !isStoreStyle(input.style) ||
    !isStoreColorMode(input.colorMode) ||
    !isOptional(input.baseColor, isStoreBaseColor) ||
    !isOptional(input.accentStrength, isStoreAccentStrength) ||
    !isOptional(input.headingFont, isStoreHeadingFont) ||
    !isOptional(input.bodyFont, isStoreBodyFont)
  ) {
    return { error: "That style isn't available. Reload the page." };
  }

  let accentColor: string | null = null;
  const rawColor = input.baseColor
    ? getBaseColorHex(input.baseColor)
    : (input.accentColor?.trim() ?? "");
  if (rawColor) {
    const contrast = resolveAccentContrast(rawColor);
    if (!contrast) {
      return { error: "Enter a 6-digit hex color such as #FFC800." };
    }
    if (!contrast.isAccessible) {
      return {
        error: contrast.suggestion
          ? `That accent needs at least 4.5:1 contrast. Try ${contrast.suggestion}.`
          : "That accent needs at least 4.5:1 contrast with black or white text.",
      };
    }
    accentColor = contrast.hex;
  }

  const saved: StyleSaveInput = {
    accentColor,
    baseColor: input.baseColor,
    style: input.style,
    colorMode: input.colorMode,
    accentStrength: input.accentStrength,
    headingFont: input.headingFont,
    bodyFont: input.bodyFont,
  };
  const isSaved = await updateStoreStyle(await getDb(), store.id, saved);
  if (!isSaved) {
    return { error: "This store changed or was removed. Reload the page." };
  }

  revalidatePath(`/dashboard/${slug}`, "layout");
  updateTag(cacheTags.store(store.id));
  return { saved };
}
