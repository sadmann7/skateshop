import type { Metadata } from "next";

import { toMajorUnits } from "./format.ts";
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

interface StructuredDataProduct {
  name: string;
  description: string | null;
  images: { url: string }[];
  variants: { price: number }[];
  rating: { average: number; count: number } | null;
}

export function getProductStructuredData(
  product: StructuredDataProduct,
  { storeName, currency }: { storeName: string; currency: string },
) {
  const prices = product.variants.map((variant) => variant.price);
  const lowPrice = Math.min(...prices);
  const highPrice = Math.max(...prices);
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    ...(product.description ? { description: product.description } : {}),
    ...(product.images.length > 0
      ? { image: product.images.map((image) => image.url) }
      : {}),
    brand: { "@type": "Brand", name: storeName },
    ...(prices.length > 0
      ? {
          offers:
            lowPrice === highPrice
              ? {
                  "@type": "Offer",
                  price: toMajorUnits(lowPrice, currency),
                  priceCurrency: currency.toUpperCase(),
                }
              : {
                  "@type": "AggregateOffer",
                  lowPrice: toMajorUnits(lowPrice, currency),
                  highPrice: toMajorUnits(highPrice, currency),
                  offerCount: prices.length,
                  priceCurrency: currency.toUpperCase(),
                },
        }
      : {}),
    ...(product.rating && product.rating.count > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: product.rating.average,
            reviewCount: product.rating.count,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
  };
}

// Escapes `<` so text in the data can't close the script element.
export function serializeStructuredData(data: object) {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
