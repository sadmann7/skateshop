import type { Metadata } from "next";

import { Main } from "@skateshop/ui/components/main";
import { Skeleton } from "@skateshop/ui/components/skeleton";
import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import { ImageIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { Suspense } from "react";

import { RatingSummary } from "@/components/product-rating";
import { StoreHeader } from "@/components/store-header";
import { getAlternates } from "@/lib/alternates";
import { getCurrentStorefront } from "@/lib/current-storefront";
import { formatPrice, isolate } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";
import { getNameDirection, getTextLanguage, type Locale } from "@/lib/locales";
import {
  getProductMetadata,
  getProductStructuredData,
  serializeStructuredData,
} from "@/lib/product-metadata";
import { formatCountries, getShippingCountries } from "@/lib/shipping";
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
import { getBuyFormProps, withLiveStock } from "./buy-form-props";
import { ProductGallery } from "./product-gallery";
import { ProductReviews, productReviewsId } from "./product-reviews";
import {
  LinkedProductSelection,
  LinkedProductSelectionProvider,
  ProductPriceDisplay,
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

  return getProductMetadata(product, {
    storeName: storefront.store.name,
    ogImageUrl: ogUrl,
    alternates: getAlternates(
      mapLocalePaths(localePaths, storefront.canonicalHref),
      storefront.locale,
      storefront.store.defaultLocale,
    ),
  });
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
  const allProducts = await getStoreProducts(store, storefront.locale);
  const moreProducts = allProducts
    .filter((item) => item.id !== product.id)
    .slice(0, 2);

  const buyForm = getBuyFormProps(storefront, product, t);
  const formattedVariants = buyForm.variants;

  return (
    <>
      <StoreHeader
        storefront={storefront}
        alternates={mapLocalePaths(localePaths, storefront.href)}
        isLanguagePromptUnderHeader
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeStructuredData(
            getProductStructuredData(product, {
              storeName: store.name,
              currency: store.currency,
            }),
          ),
        }}
      />
      <Main
        id={MAIN_CONTENT_ID}
        className="mx-auto flex w-full max-w-360 flex-1 flex-col bg-(--s-background) pb-8 lg:px-12 lg:pt-12 lg:pb-16"
      >
        <LinkedProductSelectionProvider>
          <div className="flex flex-col lg:grid lg:grid-cols-[22fr_56fr_21fr] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-8 lg:gap-y-3">
            <div className="order-1 lg:col-start-2 lg:row-span-2 lg:row-start-1">
              <ProductGallery
                productName={product.name}
                productLanguage={getTextLanguage(
                  product.locale,
                  storefront.locale,
                )}
                images={product.images}
                labels={{
                  gallery: t("store.galleryLabel"),
                  enlarge: t("store.photoEnlarge"),
                  close: t("store.photoClose"),
                  previous: t("store.photoPrevious"),
                  next: t("store.photoNext"),
                  choose: t("store.photoChoose"),
                }}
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
                className="s-heading text-2xl/7.5 text-balance wrap-anywhere text-(--s-foreground) lg:text-[30px]/9 rtl:lg:leading-11"
              >
                {product.name}
              </h1>
              {product.rating ? (
                <Link
                  href={`#${productReviewsId}`}
                  className="self-start rounded-(--s-radius-badge) transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none"
                >
                  <RatingSummary
                    rating={product.rating}
                    locale={storefront.locale}
                    t={t}
                    variant="product"
                  />
                </Link>
              ) : null}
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
                    <Skeleton
                      aria-hidden="true"
                      className="h-5 w-36 rounded-(--s-radius-badge) lg:h-5.5"
                    />
                    <Skeleton
                      aria-hidden="true"
                      className="h-5 w-32 rounded-(--s-radius-badge) lg:h-5.5"
                    />
                    <Skeleton
                      aria-hidden="true"
                      className="h-5 w-44 rounded-(--s-radius-badge) lg:h-5.5"
                    />
                    <Skeleton
                      aria-hidden="true"
                      className="h-5 w-40 rounded-(--s-radius-badge) lg:h-5.5"
                    />
                  </ShippingAccordion>
                }
              >
                <LiveShippingAccordion
                  storeId={store.id}
                  country={store.country}
                  defaultLocale={store.defaultLocale}
                  currency={store.currency}
                  locale={storefront.locale}
                />
              </Suspense>
            </div>
          </div>
        </LinkedProductSelectionProvider>

        {product.rating ? (
          <ProductReviews
            storefront={storefront}
            productId={product.id}
            rating={product.rating}
          />
        ) : null}

        {moreProducts.length > 0 ? (
          <section
            aria-labelledby="more-products-heading"
            className="flex flex-col gap-3.5 px-4 pt-3 lg:hidden"
          >
            <h2
              id="more-products-heading"
              className="s-heading text-lg/6 text-(--s-foreground)"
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
                          dir={getNameDirection(item.name)}
                          className="max-w-full self-start truncate text-(--s-foreground)"
                        >
                          {item.name}
                        </span>
                        {item.rating ? (
                          <RatingSummary
                            rating={item.rating}
                            locale={storefront.locale}
                            t={t}
                          />
                        ) : null}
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
      </Main>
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
    <LinkedProductSelection>
      <ProductPriceDisplay
        variants={variants}
        defaultVariantId={firstAvailable?.id ?? variants[0]?.id ?? null}
      />
    </LinkedProductSelection>
  );
}

interface LiveBuyFormProps extends BuyFormProps {
  storeId: string;
  productId: string;
}

async function LiveBuyForm({ storeId, productId, ...props }: LiveBuyFormProps) {
  const stock = await getLiveProductStock(storeId, productId);

  return (
    <LinkedProductSelection>
      <BuyForm {...withLiveStock(props, stock)} />
    </LinkedProductSelection>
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
  country,
  defaultLocale,
  currency,
  locale,
}: {
  storeId: string;
  country: string;
  defaultLocale: string;
  currency: string;
  locale: Locale;
}) {
  const t = getTranslator(locale);
  const rates = await getLiveShippingRates(storeId, locale);
  const countries = getShippingCountries(country, rates);
  return (
    <ShippingAccordion title={t("store.shipping")}>
      <p className="font-medium text-(--s-foreground)">
        {countries.length > 0
          ? t("store.shipsTo", {
              countries: formatCountries(countries, locale),
            })
          : t("store.pickupOnly")}
      </p>
      {rates.length > 0 ? (
        rates.map((rate) => (
          <p key={rate.id}>
            <bdi
              {...getTextLanguage(
                rate.translationLocale ?? defaultLocale,
                locale,
              )}
            >
              {rate.name}
            </bdi>{" "}
            ·{" "}
            <bdi dir="ltr">
              {rate.amount === 0
                ? t("store.shippingFree")
                : formatPrice(rate.amount, currency, locale)}
            </bdi>
          </p>
        ))
      ) : (
        <p>{t("cart.shippingFree")}</p>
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
  lowStock,
  soldOut,
}: {
  storeId: string;
  productId: string;
  lowStock: string;
  soldOut: string;
}) {
  const stock = (await getLiveProductStocks(storeId)).get(productId) ?? 0;
  if (stock > lowStockThreshold) return null;
  if (stock > 0) {
    return (
      <span className="absolute inset-s-2.5 top-2.5 z-10 inline-flex h-5.5 items-center rounded-(--s-radius-button) bg-(--s-badge-bg) px-2 text-xs/5.5 font-medium text-(--s-badge-fg) shadow-(--s-badge-shadow)">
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
