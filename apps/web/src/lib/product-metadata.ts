import type { Metadata } from "next";

import { ogSize } from "./og-helpers.ts";

export interface ProductSearchText {
  name: string;
  description: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
}

interface ProductMetadataOptions {
  storeName: string;
  ogImageUrl: string;
  alternates: Metadata["alternates"];
}

// Matches the title template in the store layout.
export function getProductSearchTitle(
  product: Pick<ProductSearchText, "name" | "seoTitle">,
  storeName: string,
) {
  return product.seoTitle || `${product.name} · ${storeName}`;
}

export function getProductSearchDescription(
  product: Pick<ProductSearchText, "description" | "seoDescription">,
) {
  return product.seoDescription || product.description || null;
}

export function getProductMetadata(
  product: ProductSearchText,
  { storeName, ogImageUrl, alternates }: ProductMetadataOptions,
): Metadata {
  const title = product.seoTitle || product.name;
  const description = getProductSearchDescription(product) ?? undefined;

  return {
    title: product.seoTitle ? { absolute: product.seoTitle } : product.name,
    description,
    alternates,
    openGraph: {
      siteName: storeName,
      title,
      description,
      type: "website",
      images: { url: ogImageUrl, ...ogSize, alt: product.name },
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [ogImageUrl],
    },
  };
}
