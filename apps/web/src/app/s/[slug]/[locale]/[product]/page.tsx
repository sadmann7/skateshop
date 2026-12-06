import type { Metadata } from "next";

import { getStoreProduct } from "@skateshop/db/storefront";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect, redirect } from "next/navigation";

import { StoreHeader } from "@/components/store-header";
import { getAlternates } from "@/lib/alternates";
import { getDb } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";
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
  if (storefront.isDefaultLocalePrefixed) permanentRedirect(canonical);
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
              isSoldOut: variant.inventory === 0,
            }))}
            labels={{
              options: t("store.variants"),
              addToCart: t("cart.add"),
              soldOut: t("store.soldOut"),
              added: t("cart.added"),
              viewCart: t("cart.view"),
            }}
            errors={{
              soldOut: t("checkout.soldOut"),
              limit: t("cart.limit"),
              full: t("cart.full"),
              unavailable: t("checkout.unavailable"),
            }}
          />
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
