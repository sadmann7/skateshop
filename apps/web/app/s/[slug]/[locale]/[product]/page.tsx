import type { Metadata } from "next";

import { getStoreProduct } from "@skateshop/db/storefront";
import { ImageIcon } from "lucide-react";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";

import { StoreHeader } from "@/components/store-header";
import { getAlternates } from "@/lib/alternates";
import { getDb } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";
import { ogSize } from "@/lib/og";
import { getStorefront, mapLocalePaths, productPath } from "@/lib/storefront";
import { decodeSegment } from "@/lib/tenancy";

import { BuyForm } from "./buy-form";

type ProductPageProps = PageProps<"/s/[slug]/[locale]/[product]">;

async function loadProduct({ params }: ProductPageProps) {
  const { slug, locale, product } = await params;
  const productSlug = decodeSegment(product);
  const storefront = await getStorefront(slug, locale);
  if (!storefront) notFound();

  const storeProduct = await getStoreProduct(
    getDb(),
    storefront.store,
    storefront.locale,
    productSlug,
  );
  if (!storeProduct) notFound();

  const localePaths = Object.fromEntries(
    storefront.locales.flatMap((alternateLocale) => {
      const alternateSlug = storeProduct.slugs[alternateLocale];
      return alternateSlug
        ? [[alternateLocale, productPath(alternateSlug)]]
        : [];
    }),
  );

  return {
    storefront,
    product: storeProduct,
    localePaths,
    requestedSlug: productSlug,
    slug,
    localeSegment: locale,
  };
}

export async function generateMetadata(
  props: ProductPageProps,
): Promise<Metadata> {
  const { storefront, product, localePaths } = await loadProduct(props);
  const ogUrl = storefront.href(
    `/meta/product/${encodeURIComponent(product.slug)}/og`,
  );

  return {
    title: product.name,
    description: product.description,
    alternates: getAlternates(
      mapLocalePaths(localePaths, storefront.canonicalHref),
      storefront.locale,
      storefront.store.defaultLocale,
    ),
    openGraph: {
      siteName: storefront.store.name,
      title: product.name,
      description: product.description ?? undefined,
      type: "website",
      images: { url: ogUrl, ...ogSize, alt: product.name },
    },
    twitter: {
      card: "summary_large_image",
      title: product.name,
      description: product.description ?? undefined,
      images: [ogUrl],
    },
  };
}

export default async function ProductPage(props: ProductPageProps) {
  const {
    storefront,
    product,
    localePaths,
    requestedSlug,
    slug,
    localeSegment,
  } = await loadProduct(props);
  const canonical = storefront.href(productPath(product.slug));
  if (storefront.isDefaultLocalePrefixed) redirect(canonical);
  if (requestedSlug !== product.slug) redirect(canonical);

  const { store } = storefront;
  const t = getTranslator(storefront.locale);
  const [firstImage, ...otherImages] = product.images;

  return (
    <>
      <StoreHeader
        storefront={storefront}
        alternates={mapLocalePaths(localePaths, storefront.href)}
      />
      <main className="mx-auto grid w-full max-w-7xl flex-1 items-start gap-6 px-4 pb-12 sm:px-10 sm:py-10 lg:grid-cols-[minmax(0,640px)_minmax(0,1fr)] lg:gap-x-14 lg:pb-18">
        <div className="-mx-4 flex flex-col gap-3 sm:mx-0">
          <div className="relative flex aspect-square items-center justify-center overflow-hidden bg-muted sm:rounded-[14px]">
            {firstImage ? (
              <Image
                src={firstImage.url}
                alt={firstImage.alt ?? product.name}
                fill
                preload
                sizes="(min-width: 1024px) 640px, 100vw"
                className="object-cover"
              />
            ) : (
              <ImageIcon
                aria-hidden="true"
                className="size-12 text-muted-foreground/35"
              />
            )}
          </div>
          {otherImages.length > 0 ? (
            <div className="flex gap-3 overflow-x-auto px-4 sm:px-0">
              {otherImages.map((image) => (
                <div
                  key={image.id}
                  className="relative size-20 shrink-0 overflow-hidden rounded-[10px] border bg-muted"
                >
                  <Image
                    src={image.url}
                    alt={image.alt ?? ""}
                    fill
                    sizes="80px"
                    className="object-cover"
                  />
                </div>
              ))}
            </div>
          ) : null}
        </div>

        <div className="flex flex-col gap-5 lg:sticky lg:top-24">
          <h1 className="text-[28px] leading-tight font-bold tracking-[-0.035em] text-balance wrap-anywhere sm:text-[40px] sm:leading-[1.1] rtl:tracking-normal">
            {product.name}
          </h1>

          <BuyForm
            slug={slug}
            locale={localeSegment}
            cartHref={storefront.href("/cart")}
            canAcceptPayments={store.canAcceptPayments}
            variants={product.variants.map((variant) => ({
              id: variant.id,
              name: variant.name,
              price: formatPrice(
                variant.price,
                store.currency,
                storefront.locale,
              ),
              stock: variant.inventory,
              isSoldOut: variant.inventory === 0,
            }))}
            labels={{
              options: t("store.variants"),
              addToCart: t("cart.add"),
              soldOut: t("store.soldOut"),
              added: t("cart.added"),
              viewCart: t("cart.view"),
              inStock: t("store.inStock", { count: "{count}" }),
            }}
            errors={{
              soldOut: t("checkout.soldOut"),
              limit: t("cart.limit"),
              full: t("cart.full"),
              unavailable: t("checkout.unavailable"),
            }}
          />

          {product.description ? (
            <p className="max-w-xl text-[15px] leading-relaxed text-pretty wrap-anywhere text-muted-foreground sm:text-base">
              {product.description}
            </p>
          ) : null}
        </div>
      </main>
    </>
  );
}
