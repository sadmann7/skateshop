import type { Metadata } from "next";

import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { Suspense } from "react";

import { StoreHeader } from "@/components/store-header";
import { getAlternates } from "@/lib/alternates";
import { getCurrentStorefront } from "@/lib/current-storefront";
import { formatPrice } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";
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
  return {
    title: product.name,
    description: product.description,
    alternates: getAlternates(
      mapLocalePaths(localePaths, storefront.canonicalHref),
      storefront.locale,
      storefront.store.defaultLocale,
    ),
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
      isSoldOut: false,
    })),
    labels: {
      options: t("store.variants"),
      addToCart: t("cart.add"),
      soldOut: t("store.soldOut"),
      added: t("cart.added"),
      viewCart: t("cart.view"),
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
      <main className="mx-auto grid max-w-6xl items-start gap-10 px-4 py-10 sm:px-6 sm:py-16 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-x-16">
        <div className="flex flex-col gap-4">
          <Link
            href={storefront.href()}
            className="self-start text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
          >
            {store.name}
          </Link>
          <h1 className="text-4xl leading-none font-extrabold tracking-[-0.03em] text-balance font-stretch-expanded sm:text-6xl">
            {product.name}
          </h1>
          {product.description ? (
            <p className="max-w-xl text-lg text-pretty text-muted-foreground">
              {product.description}
            </p>
          ) : null}
        </div>
        {firstImage ? (
          <div className="relative aspect-square overflow-hidden rounded-xl border bg-muted">
            <Image
              src={firstImage.url}
              alt={firstImage.alt ?? product.name}
              fill
              preload
              sizes="(min-width: 1152px) 704px, (min-width: 1024px) 60vw, 100vw"
              className="object-cover"
            />
          </div>
        ) : null}
        <section className="rounded-xl border bg-card p-5 sm:p-6 lg:sticky lg:top-24 lg:col-start-2 lg:row-span-3 lg:row-start-1">
          <Suspense fallback={<BuyForm {...buyForm} isLoading />}>
            <LiveBuyForm
              storeId={store.id}
              productId={product.id}
              {...buyForm}
            />
          </Suspense>
        </section>
        {otherImages.length > 0 ? (
          <div className="grid grid-cols-2 gap-4">
            {otherImages.map((image) => (
              <div
                key={image.id}
                className="relative aspect-square overflow-hidden rounded-xl border bg-muted"
              >
                <Image
                  src={image.url}
                  alt={image.alt ?? ""}
                  fill
                  sizes="(min-width: 1152px) 344px, (min-width: 1024px) 30vw, 50vw"
                  className="object-cover"
                />
              </div>
            ))}
          </div>
        ) : null}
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
        isSoldOut: (stock.inventory[variant.id] ?? 0) < 1,
      }))}
    />
  );
}
