import type { Metadata } from "next";

import { getStoreProduct } from "@skateshop/db/storefront";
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

  return (
    <>
      <StoreHeader
        storefront={storefront}
        alternates={mapLocalePaths(localePaths, storefront.href)}
      />
      <main className="mx-auto grid max-w-6xl items-start gap-10 px-4 py-10 sm:px-6 sm:py-16 lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-16">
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
        <section className="rounded-xl border bg-card p-5 sm:p-6 lg:sticky lg:top-24">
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
            }}
            errors={{
              soldOut: t("checkout.soldOut"),
              unavailable: t("checkout.unavailable"),
              failed: t("checkout.failed"),
            }}
          />
        </section>
      </main>
    </>
  );
}
