import type { Metadata } from "next";

import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import { cn } from "@skateshop/ui/lib/utils";
import { ImageIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { type ComponentProps, Suspense } from "react";

import { StoreHeader } from "@/components/store-header";
import { getAlternates } from "@/lib/alternates";
import { getCurrentStorefront } from "@/lib/current-storefront";
import { formatPrice } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";
import { getTextLanguage } from "@/lib/locales";
import { getStoreCoverText, hasStoreAccent } from "@/lib/store-branding";
import {
  getLiveProductStocks,
  getStoreProducts,
  mapLocalePaths,
  productPath,
  type Storefront,
} from "@/lib/storefront";

import { StoreCatalog, StoreCatalogFallback } from "./store-catalog";

const lowStockThreshold = 5;

function getHomePaths(storefront: Storefront) {
  return Object.fromEntries(storefront.locales.map((locale) => [locale, ""]));
}

export async function generateMetadata(): Promise<Metadata> {
  const storefront = await getCurrentStorefront();
  if (!storefront) return {};

  return {
    alternates: getAlternates(
      mapLocalePaths(getHomePaths(storefront), storefront.canonicalHref),
      storefront.locale,
      storefront.store.defaultLocale,
    ),
  };
}

export default async function StorePage() {
  const storefront = await getCurrentStorefront();
  if (!storefront) notFound();
  if (storefront.isDefaultLocalePrefixed) redirect(storefront.href());

  const { store } = storefront;
  const t = getTranslator(storefront.locale);
  const products = await getStoreProducts(store, storefront.locale);
  const alternates = mapLocalePaths(getHomePaths(storefront), storefront.href);
  const { headline, tagline } = getStoreCoverText(store, storefront.locale);
  const hasPhotoCover = Boolean(store.coverImage);
  const hasAccent = hasStoreAccent(store.accentColor);
  const hasAccentCover = !hasPhotoCover && hasAccent;
  const productCountLabel =
    products.length === 1
      ? t("store.productCountOne", { count: 1 })
      : t("store.productCountMany", { count: products.length });

  const sortLabels = {
    label: t("store.sortLabel"),
    featured: t("store.sortFeatured"),
    newest: t("store.sortNewest"),
    priceAsc: t("store.sortPriceAsc"),
    priceDesc: t("store.sortPriceDesc"),
  };

  const catalogItems = products.map((product) => {
    const formattedPrice = formatPrice(
      product.price,
      store.currency,
      storefront.locale,
    );

    return {
      id: product.id,
      price: product.price,
      createdAt: product.createdAt,
      node: (
        <li>
          <Link
            href={storefront.href(productPath(product.slug))}
            prefetch
            className="group flex h-full flex-col gap-2.5 rounded-(--s-radius-tile) focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:ring-offset-4 focus-visible:ring-offset-(--s-background) focus-visible:outline-none md:gap-3"
          >
            <div className="relative flex aspect-4/5 items-center justify-center overflow-hidden rounded-(--s-radius-tile) bg-(--s-tile) shadow-(--s-tile-shadow-phone) transition-[box-shadow,background-color] duration-150 group-hover:bg-(--s-tile-hover) group-hover:shadow-(--s-tile-shadow-hover) md:shadow-(--s-tile-shadow)">
              {product.image ? (
                <Image
                  src={product.image.url}
                  alt=""
                  fill
                  sizes="(min-width: 1024px) 25vw, (min-width: 768px) 33vw, 50vw"
                  className="object-cover"
                />
              ) : (
                <ImageIcon
                  aria-hidden="true"
                  className="size-8 text-(--s-soft)/35"
                />
              )}
              <Suspense>
                <ProductTileOverlay
                  storeId={store.id}
                  productId={product.id}
                  hasAccent={hasAccent}
                  labels={{
                    lowStock: t("store.lowStock", {
                      count: "{count}",
                    }),
                    soldOut: t("store.soldOut"),
                  }}
                />
              </Suspense>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-(--s-tile-ring-overlay) transition-shadow duration-150 group-hover:shadow-(--s-tile-ring-overlay-hover)"
              />
            </div>

            <div className="flex flex-col gap-0.5 text-sm/5 md:flex-row md:items-baseline md:justify-between md:gap-3 md:text-base/6">
              <span
                {...getTextLanguage(product.locale, storefront.locale)}
                className="min-w-0 truncate text-(--s-foreground) transition-colors duration-150 md:text-(--s-body) md:group-hover:text-(--s-foreground)"
              >
                {product.name}
              </span>
              <Suspense
                fallback={
                  <ProductPrice
                    product={product}
                    formattedPrice={formattedPrice}
                    fromLabel={t("store.fromLabel")}
                  />
                }
              >
                <LiveProductPrice
                  storeId={store.id}
                  product={product}
                  formattedPrice={formattedPrice}
                  fromLabel={t("store.fromLabel")}
                  soldOut={t("store.soldOut")}
                />
              </Suspense>
            </div>
          </Link>
        </li>
      ),
    };
  });

  return (
    <>
      <StoreHeader storefront={storefront} alternates={alternates} />
      <main
        id={MAIN_CONTENT_ID}
        className="flex flex-1 flex-col bg-(--s-background)"
      >
        <section
          style={
            hasAccentCover
              ? {
                  backgroundColor: "var(--store-accent)",
                  color: "var(--store-accent-foreground)",
                }
              : undefined
          }
          className={cn(
            "relative overflow-hidden",
            hasPhotoCover
              ? "bg-(--s-tile) text-white"
              : hasAccentCover
                ? undefined
                : "border-b border-(--s-line) bg-(--s-background)",
          )}
        >
          {store.coverImage ? (
            <>
              <Image
                src={store.coverImage}
                alt=""
                fill
                preload
                sizes="100vw"
                className="object-cover"
              />
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-linear-to-t from-black/75 via-black/40 to-black/20"
              />
            </>
          ) : null}

          <div className="relative mx-auto flex min-h-50 max-w-360 items-center px-5 py-8 md:min-h-0 md:px-6 md:pt-18 md:pb-14 lg:px-12 lg:pt-24 lg:pb-18">
            <div className="relative z-10 flex max-w-180 min-w-0 flex-col gap-2.5 md:gap-4 rtl:md:gap-3">
              <h1
                className={cn(
                  "text-[34px]/9.5 font-semibold tracking-[-0.03em] text-balance wrap-anywhere md:text-5xl/13 md:tracking-normal rtl:tracking-normal rtl:md:text-[44px]/15",
                  hasAccentCover && "font-bold md:font-semibold",
                  !hasPhotoCover && !hasAccentCover && "text-(--s-foreground)",
                )}
              >
                {headline}
              </h1>
              {tagline ? (
                <p
                  className={cn(
                    "text-[15px]/5.5 text-pretty wrap-anywhere md:text-base/6 rtl:md:leading-7",
                    hasPhotoCover
                      ? "text-white/90"
                      : hasAccentCover
                        ? "opacity-90"
                        : "text-(--s-body)",
                  )}
                >
                  {tagline}
                </p>
              ) : null}
            </div>
          </div>
        </section>

        <section
          aria-labelledby="catalog-heading"
          className="mx-auto flex w-full max-w-360 flex-1 flex-col px-4 pt-8 pb-12 md:px-6 md:pt-12 md:pb-24 lg:px-12"
        >
          {products.length > 0 ? (
            <Suspense
              fallback={
                <StoreCatalogFallback
                  heading={t("store.catalogTitle")}
                  countLabel={productCountLabel}
                  items={catalogItems}
                  sortLabels={sortLabels}
                />
              }
            >
              <StoreCatalog
                heading={t("store.catalogTitle")}
                countLabel={productCountLabel}
                items={catalogItems}
                sortLabels={sortLabels}
              />
            </Suspense>
          ) : (
            <div className="flex flex-col gap-5 md:gap-8">
              <h2
                id="catalog-heading"
                className="text-[22px]/7 font-medium tracking-[-0.03em] text-(--s-foreground) md:text-[32px]/10 md:font-semibold md:tracking-normal rtl:font-semibold rtl:tracking-normal rtl:md:text-[30px]/11"
              >
                {t("store.catalogTitle")}
              </h2>
              <p className="rounded-(--s-radius-tile) border border-dashed border-(--s-line) p-8 text-sm/5 text-(--s-soft)">
                {t("store.empty")}
              </p>
            </div>
          )}
        </section>
      </main>
    </>
  );
}

interface ProductPriceProps {
  product: { hasMultiplePrices: boolean };
  formattedPrice: string;
  fromLabel: string;
}

function ProductPrice({
  product,
  formattedPrice,
  fromLabel,
}: ProductPriceProps) {
  return (
    <span className="inline-flex shrink-0 flex-wrap items-baseline gap-1 text-(--s-soft) tabular-nums">
      {product.hasMultiplePrices ? <span>{fromLabel}</span> : null}
      <bdi dir="ltr">{formattedPrice}</bdi>
    </span>
  );
}

interface LiveProductPriceProps extends ProductPriceProps {
  storeId: string;
  product: { id: string; hasMultiplePrices: boolean };
  soldOut: string;
}

async function LiveProductPrice({
  storeId,
  soldOut,
  ...props
}: LiveProductPriceProps) {
  const stocks = await getLiveProductStocks(storeId);
  if ((stocks.get(props.product.id) ?? 0) > 0)
    return <ProductPrice {...props} />;

  return <span className="shrink-0 text-(--s-soft)">{soldOut}</span>;
}

interface ProductTileOverlayProps {
  storeId: string;
  productId: string;
  hasAccent: boolean;
  labels: { lowStock: string; soldOut: string };
}

async function ProductTileOverlay({
  storeId,
  productId,
  hasAccent,
  labels,
}: ProductTileOverlayProps) {
  const stock = (await getLiveProductStocks(storeId)).get(productId) ?? 0;
  if (stock > lowStockThreshold) return null;
  if (stock > 0) {
    return (
      <TileBadge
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
            ? undefined
            : "bg-(--s-background) text-(--s-foreground) shadow-(--s-badge-ring)"
        }
      >
        {labels.lowStock.replace("{count}", String(stock))}
      </TileBadge>
    );
  }
  return (
    <>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-(--s-tile)/50"
      />
      <TileBadge className="bg-(--s-sold-out-bg) text-(--s-sold-out-foreground)">
        {labels.soldOut}
      </TileBadge>
    </>
  );
}

function TileBadge({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "absolute inset-s-2.5 top-2.5 z-10 inline-flex h-5.5 items-center rounded-(--s-radius-button) px-2 text-xs/5.5 font-medium md:inset-s-3 md:top-3 md:rounded-(--s-radius-badge)",
        className,
      )}
      {...props}
    />
  );
}
