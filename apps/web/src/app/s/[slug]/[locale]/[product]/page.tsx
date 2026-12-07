import type { Metadata } from "next";

import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import { ImageIcon } from "lucide-react";
import Image from "next/image";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { Suspense } from "react";

import { StoreHeader } from "@/components/store-header";
import { getAlternates } from "@/lib/alternates";
import { getCurrentStorefront } from "@/lib/current-storefront";
import { formatPrice } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";
import { getTextLanguage } from "@/lib/locales";
import { ogSize } from "@/lib/og";
import {
  getLiveProductStock,
  getStoreProductBySlug,
  mapLocalePaths,
  productPath,
} from "@/lib/storefront";
import { decodeSegment } from "@/lib/tenancy";

import { BuyForm, type BuyFormProps } from "./buy-form";

type ProductPageProps = PageProps<"/s/[slug]/[locale]/[product]">;

async function loadProduct(params: ProductPageProps["params"]) {
  const { product } = await params;
  const productSlug = decodeSegment(product);
  const storefront = await getCurrentStorefront();
  if (!storefront) notFound();

  const storeProduct = await getStoreProductBySlug(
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
  };
}

export async function generateMetadata({
  params,
}: ProductPageProps): Promise<Metadata> {
  const { storefront, product, localePaths } = await loadProduct(params);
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

export const instant = false;

const placeholderProductSlug = "_placeholder";

// A listed product lets the page read params outside Suspense, so other
// products render on request and can still answer 404 or 308.
export function generateStaticParams() {
  return [{ product: placeholderProductSlug }];
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { storefront, product, localePaths, requestedSlug } =
    await loadProduct(params);
  const canonical = storefront.href(productPath(product.slug));
  if (storefront.isDefaultLocalePrefixed) redirect(canonical);
  if (requestedSlug !== product.slug) permanentRedirect(canonical);

  const { store } = storefront;
  const t = getTranslator(storefront.locale);
  const [firstImage, ...otherImages] = product.images;
  const buyForm = {
    slug: store.slug,
    locale: storefront.locale,
    cartHref: storefront.href("/cart"),
    canAcceptPayments: store.canAcceptPayments,
    variants: product.variants.map((variant) => ({
      id: variant.id,
      name: variant.name,
      price: formatPrice(variant.price, store.currency, storefront.locale),
      stock: 0,
      isSoldOut: false,
    })),
    labels: {
      options: t("store.variants"),
      addToCart: t("cart.add"),
      soldOut: t("store.soldOut"),
      added: t("cart.added"),
      viewCart: t("cart.view"),
      inStock: t("store.inStock", { count: "{count}" }),
    },
    errors: {
      soldOut: t("checkout.soldOut"),
      limit: t("cart.limit"),
      full: t("cart.full"),
      unavailable: t("checkout.unavailable"),
    },
  } satisfies BuyFormProps;

  return (
    <>
      <StoreHeader
        storefront={storefront}
        alternates={mapLocalePaths(localePaths, storefront.href)}
      />
      <main
        id={MAIN_CONTENT_ID}
        className="mx-auto grid w-full max-w-7xl flex-1 items-start gap-6 px-4 pb-12 sm:px-10 sm:py-10 lg:grid-cols-[minmax(0,640px)_minmax(0,1fr)] lg:gap-x-14 lg:pb-18"
      >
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
          <h1
            {...getTextLanguage(product.locale, storefront.locale)}
            className="text-[28px] leading-tight font-bold tracking-[-0.035em] text-balance wrap-anywhere sm:text-[40px] sm:leading-[1.1] rtl:tracking-normal"
          >
            {product.name}
          </h1>

          <Suspense fallback={<BuyForm {...buyForm} isLoading />}>
            <LiveBuyForm
              storeId={store.id}
              productId={product.id}
              {...buyForm}
            />
          </Suspense>

          {product.description ? (
            <p
              {...getTextLanguage(product.descriptionLocale, storefront.locale)}
              className="max-w-xl text-[15px] leading-relaxed text-pretty wrap-anywhere text-muted-foreground sm:text-base"
            >
              {product.description}
            </p>
          ) : null}
        </div>
      </main>
    </>
  );
}

interface LiveBuyFormProps extends BuyFormProps {
  storeId: string;
  productId: string;
}

async function LiveBuyForm({
  storeId,
  productId,
  variants,
  ...props
}: LiveBuyFormProps) {
  const stock = await getLiveProductStock(storeId, productId);

  return (
    <BuyForm
      {...props}
      canAcceptPayments={stock.canAcceptPayments}
      variants={variants.map((variant) => ({
        ...variant,
        stock: stock.inventory[variant.id] ?? 0,
        isSoldOut: (stock.inventory[variant.id] ?? 0) < 1,
      }))}
    />
  );
}
