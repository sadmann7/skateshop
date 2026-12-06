import type { Metadata } from "next";

import { getStoreProduct } from "@skateshop/db/storefront";
import { cn } from "@skateshop/ui/lib/utils";
import Image from "next/image";
import { notFound, permanentRedirect, redirect } from "next/navigation";

import { StoreHeader } from "@/components/store-header";
import { getAlternates } from "@/lib/alternates";
import { getDb } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";
import { getStorefront, mapLocalePaths, productPath } from "@/lib/storefront";
import { decodeSegment } from "@/lib/tenancy";

import { BuyButton } from "./buy-button";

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
  const [image] = product.images;
  return {
    title: product.name,
    description: product.description,
    alternates: getAlternates(
      mapLocalePaths(localePaths, storefront.canonicalHref),
      storefront.locale,
      storefront.store.defaultLocale,
    ),
    openGraph: image
      ? {
          images: [
            {
              url: image.url,
              width: image.width ?? undefined,
              height: image.height ?? undefined,
              alt: image.alt ?? product.name,
            },
          ],
        }
      : undefined,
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
  const hasImages = product.images.length > 0;

  return (
    <>
      <StoreHeader
        storefront={storefront}
        alternates={mapLocalePaths(localePaths, storefront.href)}
      />
      <main
        className={
          hasImages
            ? "mx-auto grid max-w-5xl gap-8 px-6 py-10 md:grid-cols-2 md:gap-10"
            : "mx-auto flex max-w-3xl flex-col gap-8 px-6 py-10"
        }
      >
        {hasImages ? (
          <div className="contents md:flex md:flex-col md:gap-3">
            {product.images.map((image, index) => (
              <div
                key={image.id}
                className={cn(
                  "relative aspect-square overflow-hidden rounded-lg bg-muted",
                  index > 0 && "order-2 md:order-none",
                )}
              >
                <Image
                  src={image.url}
                  alt={image.alt ?? (index === 0 ? product.name : "")}
                  fill
                  preload={index === 0}
                  sizes="(min-width: 1024px) 480px, (min-width: 768px) 50vw, 100vw"
                  className="object-cover"
                />
              </div>
            ))}
          </div>
        ) : null}
        <div
          className={cn(
            "flex flex-col gap-8",
            hasImages &&
              "order-1 md:sticky md:top-10 md:order-none md:self-start",
          )}
        >
          <div className="flex flex-col gap-2">
            <h1 className="text-3xl font-semibold tracking-tight">
              {product.name}
            </h1>
            {product.description ? (
              <p className="max-w-prose text-muted-foreground">
                {product.description}
              </p>
            ) : null}
          </div>
          <section className="flex flex-col gap-3">
            <h2 className="text-sm font-medium">{t("store.variants")}</h2>
            <ul className="flex flex-col divide-y rounded-lg border">
              {product.variants.map((variant) => (
                <li
                  key={variant.id}
                  className="flex items-center justify-between gap-4 px-4 py-3"
                >
                  <div className="flex flex-col gap-0.5">
                    <bdi>{variant.name}</bdi>
                    <span className="text-sm text-muted-foreground">
                      {variant.inventory === 0
                        ? t("store.soldOut")
                        : formatPrice(
                            variant.price,
                            store.currency,
                            storefront.locale,
                          )}
                    </span>
                  </div>
                  {variant.inventory > 0 && store.canAcceptPayments ? (
                    <BuyButton
                      slug={slug}
                      locale={localeSegment}
                      product={product.slug}
                      variantId={variant.id}
                      label={t("store.buy")}
                      errors={{
                        soldOut: t("checkout.soldOut"),
                        unavailable: t("checkout.unavailable"),
                        failed: t("checkout.failed"),
                      }}
                    />
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>
    </>
  );
}
