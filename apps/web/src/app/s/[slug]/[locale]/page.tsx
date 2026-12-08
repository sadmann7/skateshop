import type { Metadata } from "next";

import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import { cn } from "@skateshop/ui/lib/utils";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";

import { StoreHeader } from "@/components/store-header";
import { getAlternates } from "@/lib/alternates";
import { getCurrentStorefront } from "@/lib/current-storefront";
import { getTranslator } from "@/lib/i18n";
import { getStoreCoverText, hasStoreAccent } from "@/lib/store-branding";
import {
  getStoreCollections,
  getStoreProducts,
  mapLocalePaths,
  type Storefront,
} from "@/lib/storefront";

import { CollectionNav } from "./collection-nav";
import {
  getCatalogItems,
  getProductCountLabel,
  getSortLabels,
} from "./product-grid";
import { StoreCatalog, StoreCatalogFallback } from "./store-catalog";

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
  const [products, collections] = await Promise.all([
    getStoreProducts(store, storefront.locale),
    getStoreCollections(store, storefront.locale),
  ]);
  const alternates = mapLocalePaths(getHomePaths(storefront), storefront.href);
  const { headline, tagline } = getStoreCoverText(store, storefront.locale);
  const hasPhotoCover = Boolean(store.coverImage);
  const hasAccent = hasStoreAccent(store.accentColor);
  const hasAccentCover = !hasPhotoCover && hasAccent;
  const productCountLabel = getProductCountLabel(t, products.length);
  const sortLabels = getSortLabels(t);
  const catalogItems = getCatalogItems(storefront, products, t);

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
          className="mx-auto flex w-full max-w-360 flex-1 flex-col gap-6 px-4 pt-8 pb-12 md:gap-10 md:px-6 md:pt-12 md:pb-24 lg:px-12"
        >
          <CollectionNav
            storefront={storefront}
            collections={collections}
            currentId=""
            label={t("store.collections")}
            allLabel={t("store.allProducts")}
          />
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
