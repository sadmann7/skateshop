import type { Metadata } from "next";

import { getStoreProduct } from "@skateshop/db/storefront";
import { ChevronRightIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect, redirect } from "next/navigation";

import { ProductPlaceholder } from "@/components/product-placeholder";
import { StoreFooter } from "@/components/store-footer";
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
  const alternates = mapLocalePaths(localePaths, storefront.href);

  return (
    <>
      <StoreHeader storefront={storefront} alternates={alternates} />
      <main className="mx-auto grid w-full max-w-7xl items-start gap-10 px-4 pt-6 pb-20 sm:px-6 sm:pt-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-x-16 lg:px-8">
        <nav
          aria-label={t("store.breadcrumb")}
          className="text-sm lg:col-span-2"
        >
          <ol className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
            <li>
              <Link
                href={storefront.href()}
                className="transition-colors hover:text-foreground"
              >
                {store.name}
              </Link>
            </li>
            <li aria-hidden="true">
              <ChevronRightIcon className="size-3.5 rtl:rotate-180" />
            </li>
            <li>
              <span aria-current="page" className="text-foreground">
                {product.name}
              </span>
            </li>
          </ol>
        </nav>
        <div className="flex flex-col gap-4">
          <div className="@container relative aspect-square overflow-hidden rounded-2xl bg-muted">
            {firstImage ? (
              <Image
                src={firstImage.url}
                alt={firstImage.alt ?? product.name}
                fill
                preload
                sizes="(min-width: 1280px) 680px, (min-width: 1024px) 55vw, 100vw"
                className="object-cover"
              />
            ) : (
              <ProductPlaceholder name={product.name} seed={store.slug} />
            )}
          </div>
          {otherImages.length > 0 ? (
            <div className="grid grid-cols-2 gap-4">
              {otherImages.map((image) => (
                <div
                  key={image.id}
                  className="relative aspect-square overflow-hidden rounded-2xl bg-muted"
                >
                  <Image
                    src={image.url}
                    alt={image.alt ?? ""}
                    fill
                    sizes="(min-width: 1280px) 330px, (min-width: 1024px) 27vw, 50vw"
                    className="object-cover"
                  />
                </div>
              ))}
            </div>
          ) : null}
        </div>
        <div className="flex flex-col gap-8 lg:sticky lg:top-24">
          <div className="flex flex-col gap-4">
            <h1 className="text-3xl leading-[1.05] font-extrabold tracking-[-0.03em] text-balance font-stretch-expanded sm:text-4xl">
              {product.name}
            </h1>
            {product.description ? (
              <p className="text-pretty text-muted-foreground">
                {product.description}
              </p>
            ) : null}
          </div>
          <BuyForm
            slug={slug}
            locale={localeSegment}
            product={product.slug}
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
              buy: t("store.buy"),
              soldOut: t("store.soldOut"),
              secureCheckout: t("store.secureCheckout"),
              guestCheckout: t("store.guestCheckout"),
            }}
            errors={{
              soldOut: t("checkout.soldOut"),
              unavailable: t("checkout.unavailable"),
              failed: t("checkout.failed"),
            }}
          />
        </div>
      </main>
      <StoreFooter storefront={storefront} alternates={alternates} />
    </>
  );
}
