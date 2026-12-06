import { locale, slug } from "next/root-params";

import { getStorefront } from "@/lib/storefront";

export async function getCurrentStorefront() {
  const [storeSlug, localeSegment] = await Promise.all([slug(), locale()]);
  if (!storeSlug || !localeSegment) return null;
  return getStorefront(storeSlug, localeSegment);
}
