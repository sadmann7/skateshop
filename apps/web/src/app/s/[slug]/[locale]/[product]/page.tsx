import type { Metadata } from "next";

import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import { ImageIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { Suspense } from "react";

import { StoreHeader } from "@/components/store-header";
import { getAlternates } from "@/lib/alternates";
import { getCurrentStorefront } from "@/lib/current-storefront";
import { formatPrice, isolate } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";
import { getTextLanguage } from "@/lib/locales";
import { ogSize } from "@/lib/og";
import { hasStoreAccent } from "@/lib/store-branding";
import {
  getLiveProductStock,
  getLiveProductStocks,
  getLiveShippingRates,
  getStoreProductBySlug,
  getStoreProducts,
  mapLocalePaths,
  productPath,
} from "@/lib/storefront";
import { decodeSegment } from "@/lib/tenancy";

import { BuyForm, type BuyFormProps } from "./buy-form";
import { ProductGallery } from "./product-gallery";
import {
  ProductPriceDisplay,
  ProductSelectionProvider,
} from "./product-selection";

const lowStockThreshold = 5;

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
  const hasAccent = hasStoreAccent(store.accentColor);
  const allProducts = await getStoreProducts(store, storefront.locale);
  const moreProducts = allProducts
    .filter((item) => item.id !== product.id)
    .slice(0, 2);

  const formattedVariants = product.variants.map((variant) => ({
    id: variant.id,
    name: variant.name,
    price: formatPrice(variant.price, store.currency, storefront.locale),
    stock: 0,
    isSoldOut: false,
  }));

  const buyForm = {
    slug: store.slug,
    locale: storefront.locale,
    productName: product.name,
    cartHref: storefront.href("/cart"),
    hasAccent,
    canAcceptPayments: store.canAcceptPayments,
    variants: formattedVariants,
    labels: {
      options:
        product.optionNames.length > 0
          ? product.optionNames.join(" / ")
          : t("store.variants"),
      addToCart: t("cart.add"),
      adding: t("cart.adding"),
      soldOut: t("store.soldOut"),
      variantSoldOut: t("store.variantSoldOut", { variant: "{variant}" }),
      variantsSoldOut: t("store.variantsSoldOut", { variants: "{variants}" }),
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
        className="mx-auto flex w-full max-w-360 flex-1 flex-col bg-(--s-background) pb-8 lg:px-12 lg:pt-12 lg:pb-16"
      >
        <ProductSelectionProvider>
          <div className="flex flex-col lg:grid lg:grid-cols-[22fr_56fr_21fr] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-8 lg:gap-y-3">
            <div className="order-1 lg:col-start-2 lg:row-span-2 lg:row-start-1">
              <ProductGallery
                productName={product.name}
                images={product.images}
                galleryLabel={t("store.galleryLabel")}
                photoNumberTemplate={t("store.photoNumber", {
                  index: "{index}",
                  total: "{total}",
                })}
              />
            </div>

            <div className="order-2 flex flex-col gap-1 px-4 pt-5 lg:col-start-1 lg:row-start-1 lg:gap-3 lg:px-0 lg:pt-2">
              <Link
                href={storefront.href()}
                className="self-start text-[13px]/5 text-(--s-soft) transition-colors hover:text-(--s-foreground) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none lg:text-sm/5"
              >
                {t("store.allProducts")}
              </Link>
              <h1
                {...getTextLanguage(product.locale, storefront.locale)}
                className="text-2xl/7.5 font-semibold tracking-[-0.02em] text-balance wrap-anywhere text-(--s-foreground) lg:text-[30px]/9 lg:tracking-normal rtl:tracking-normal rtl:lg:leading-11"
              >
                {product.name}
              </h1>
              <Suspense
                fallback={<ProductPriceDisplay variants={formattedVariants} />}
              >
                <LiveProductPriceDisplay
                  storeId={store.id}
                  productId={product.id}
                  variants={formattedVariants}
                />
              </Suspense>
            </div>

            <div className="order-3 px-4 pt-4 lg:sticky lg:top-24 lg:col-start-3 lg:row-span-2 lg:row-start-1 lg:px-0 lg:pt-2">
              <Suspense fallback={<BuyForm {...buyForm} isLoading />}>
                <LiveBuyForm
                  storeId={store.id}
                  productId={product.id}
                  {...buyForm}
                />
              </Suspense>
            </div>

            <div className="order-4 flex flex-col gap-5 px-4 py-6 lg:col-start-1 lg:row-start-2 lg:gap-6 lg:px-0 lg:py-0">
              {product.description ? (
                <p
                  {...getTextLanguage(
                    product.descriptionLocale,
                    storefront.locale,
                  )}
                  className="text-[15px]/6 text-pretty wrap-anywhere text-(--s-body) lg:text-base/6 rtl:lg:leading-7"
                >
                  {product.description}
                </p>
              ) : null}

              <Suspense
                fallback={
                  <ShippingAccordion title={t("store.shipping")}>
                    <div
                      aria-hidden="true"
                      className="flex flex-col gap-2 motion-safe:animate-pulse"
                    >
                      <div className="h-4 w-36 rounded-(--s-radius-badge) bg-(--s-tile)" />
                      <div className="h-4 w-44 rounded-(--s-radius-badge) bg-(--s-tile)" />
                    </div>
                  </ShippingAccordion>
                }
              >
                <LiveShippingAccordion
                  storeId={store.id}
                  title={t("store.shipping")}
                  freeLabel={t("store.shippingFree")}
                  emptyLabel={t("cart.shippingFree")}
                  currency={store.currency}
                  locale={storefront.locale}
                />
              </Suspense>
            </div>
          </div>
        </ProductSelectionProvider>

        {moreProducts.length > 0 ? (
          <section
            aria-labelledby="more-products-heading"
            className="flex flex-col gap-3.5 px-4 pt-3 lg:hidden"
          >
            <h2
              id="more-products-heading"
              className="text-lg/6 font-semibold tracking-[-0.02em] text-(--s-foreground) rtl:tracking-normal"
            >
              {t("store.moreFrom", { store: isolate(store.name) })}
            </h2>
            <ul className="grid grid-cols-2 gap-3">
              {moreProducts.map((item) => {
                const formattedPrice = formatPrice(
                  item.price,
                  store.currency,
                  storefront.locale,
                );
                return (
                  <li key={item.id}>
                    <Link
                      href={storefront.href(productPath(item.slug))}
                      prefetch
                      className="group flex h-full flex-col gap-2.5 rounded-(--s-radius-tile) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:ring-offset-4 focus-visible:ring-offset-(--s-background) focus-visible:outline-none"
                    >
                      <div className="relative flex aspect-4/5 items-center justify-center overflow-hidden rounded-(--s-radius-tile) bg-(--s-tile) shadow-(--s-tile-shadow-phone)">
                        {item.image ? (
                          <Image
                            src={item.image.url}
                            alt=""
                            fill
                            sizes="50vw"
                            className="object-cover"
                          />
                        ) : (
                          <ImageIcon
                            aria-hidden="true"
                            className="size-8 text-(--s-soft)/35"
                          />
                        )}
                        <Suspense>
                          <MoreProductBadge
                            storeId={store.id}
                            productId={item.id}
                            hasAccent={hasAccent}
                            lowStock={t("store.lowStock", { count: "{count}" })}
                            soldOut={t("store.soldOut")}
                          />
                        </Suspense>
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-(--s-tile-ring-overlay)"
                        />
                      </div>
                      <div className="flex flex-col gap-0.5 text-sm/5">
                        <span
                          {...getTextLanguage(item.locale, storefront.locale)}
                          className="truncate text-(--s-foreground)"
                        >
                          {item.name}
                        </span>
                        <Suspense
                          fallback={
                            <span className="inline-flex flex-wrap items-baseline gap-1 text-(--s-soft) tabular-nums">
                              {item.hasMultiplePrices ? (
                                <span>{t("store.fromLabel")}</span>
                              ) : null}
                              <bdi dir="ltr">{formattedPrice}</bdi>
                            </span>
                          }
                        >
                          <LiveMoreProductPrice
                            storeId={store.id}
                            productId={item.id}
                            hasMultiplePrices={item.hasMultiplePrices}
                            formattedPrice={formattedPrice}
                            fromLabel={t("store.fromLabel")}
                            soldOut={t("store.soldOut")}
                          />
                        </Suspense>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}
      </main>
    </>
  );
}

async function LiveProductPriceDisplay({
  storeId,
  productId,
  variants,
}: {
  storeId: string;
  productId: string;
  variants: { id: string; price: string }[];
}) {
  const stock = await getLiveProductStock(storeId, productId);
  const firstAvailable = variants.find(
    (variant) => (stock.inventory[variant.id] ?? 0) > 0,
  );
  return (
    <ProductPriceDisplay
      variants={variants}
      defaultVariantId={firstAvailable?.id ?? variants[0]?.id ?? null}
    />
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

interface ShippingAccordionProps {
  title: string;
  children: React.ReactNode;
}

function ShippingAccordion({ title, children }: ShippingAccordionProps) {
  return (
    <details open className="group border-y border-(--s-line) py-3.5 lg:py-4">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-(--s-radius-badge) text-sm/5 font-medium text-(--s-foreground) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none lg:font-normal lg:text-(--s-body) [&::-webkit-details-marker]:hidden">
        <span>{title}</span>
        <span
          aria-hidden="true"
          className="text-sm/5 text-(--s-soft) group-open:hidden lg:text-lg/5 lg:text-(--s-body)"
        >
          +
        </span>
        <span
          aria-hidden="true"
          className="hidden text-sm/5 text-(--s-soft) group-open:inline lg:text-lg/5 lg:text-(--s-body)"
        >
          −
        </span>
      </summary>
      <div className="mt-2 flex flex-col gap-1.5 text-[13px]/5 text-(--s-body) lg:gap-2 lg:text-sm/5.5 lg:text-(--s-soft)">
        {children}
      </div>
    </details>
  );
}

async function LiveShippingAccordion({
  storeId,
  title,
  freeLabel,
  emptyLabel,
  currency,
  locale,
}: {
  storeId: string;
  title: string;
  freeLabel: string;
  emptyLabel: string;
  currency: string;
  locale: string;
}) {
  const rates = await getLiveShippingRates(storeId);
  return (
    <ShippingAccordion title={title}>
      {rates.length > 0 ? (
        rates.map((rate) => (
          <p key={rate.id}>
            <bdi>{rate.name}</bdi> ·{" "}
            <bdi dir="ltr">
              {rate.amount === 0
                ? freeLabel
                : formatPrice(rate.amount, currency, locale)}
            </bdi>
          </p>
        ))
      ) : (
        <p>{emptyLabel}</p>
      )}
    </ShippingAccordion>
  );
}

async function LiveMoreProductPrice({
  storeId,
  productId,
  hasMultiplePrices,
  formattedPrice,
  fromLabel,
  soldOut,
}: {
  storeId: string;
  productId: string;
  hasMultiplePrices: boolean;
  formattedPrice: string;
  fromLabel: string;
  soldOut: string;
}) {
  const stock = (await getLiveProductStocks(storeId)).get(productId) ?? 0;
  if (stock === 0) return <span className="text-(--s-soft)">{soldOut}</span>;
  return (
    <span className="inline-flex flex-wrap items-baseline gap-1 text-(--s-soft) tabular-nums">
      {hasMultiplePrices ? <span>{fromLabel}</span> : null}
      <bdi dir="ltr">{formattedPrice}</bdi>
    </span>
  );
}

async function MoreProductBadge({
  storeId,
  productId,
  hasAccent,
  lowStock,
  soldOut,
}: {
  storeId: string;
  productId: string;
  hasAccent: boolean;
  lowStock: string;
  soldOut: string;
}) {
  const stock = (await getLiveProductStocks(storeId)).get(productId) ?? 0;
  if (stock > lowStockThreshold) return null;
  if (stock > 0) {
    return (
      <span
        style={
          hasAccent
            ? {
                backgroundColor: "var(--store-accent)",
                color: "var(--store-accent-foreground)",
                boxShadow: "var(--s-accent-edge)",
              }
            : undefined
        }
        className={
          hasAccent
            ? "absolute inset-s-2.5 top-2.5 z-10 inline-flex h-5.5 items-center rounded-(--s-radius-button) px-2 text-xs/5.5 font-medium"
            : "absolute inset-s-2.5 top-2.5 z-10 inline-flex h-5.5 items-center rounded-(--s-radius-button) bg-(--s-background) px-2 text-xs/5.5 font-medium text-(--s-foreground) shadow-(--s-badge-ring)"
        }
      >
        {lowStock.replace("{count}", String(stock))}
      </span>
    );
  }
  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-(--s-tile)/50"
      />
      <span className="absolute inset-s-2.5 top-2.5 z-10 inline-flex h-5.5 items-center rounded-(--s-radius-button) bg-(--s-sold-out-bg) px-2 text-xs/5.5 font-medium text-(--s-sold-out-foreground)">
        {soldOut}
      </span>
    </>
  );
}
