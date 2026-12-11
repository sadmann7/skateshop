import type { Metadata } from "next";

import { Main } from "@skateshop/ui/components/main";
import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";

import type { Translator } from "@/lib/i18n";

import { StoreHeader } from "@/components/store-header";
import { getCurrentStorefront } from "@/lib/current-storefront";
import { getTranslator } from "@/lib/i18n";
import {
  getStoreCollections,
  mapLocalePaths,
  maxSearchLength,
  normalizeSearch,
  searchPath,
  searchStore,
  type Storefront,
} from "@/lib/storefront";

import { CollectionNav } from "../collection-nav";
import { getCatalogItems, getSortLabels } from "../product-grid";
import {
  StoreCatalog,
  StoreCatalogFallback,
  StoreCatalogSkeleton,
} from "../store-catalog";
import { SearchForm } from "./search-form";

type SearchPageProps = PageProps<"/s/[slug]/[locale]/search">;

export async function generateMetadata(): Promise<Metadata> {
  const storefront = await getCurrentStorefront();
  if (!storefront) return {};

  const t = getTranslator(storefront.locale);
  return { title: t("store.searchTitle"), robots: { index: false } };
}

export default async function SearchPage({ searchParams }: SearchPageProps) {
  const storefront = await getCurrentStorefront();
  if (!storefront) notFound();

  const t = getTranslator(storefront.locale);
  const alternates = mapLocalePaths(
    Object.fromEntries(storefront.locales.map((code) => [code, searchPath])),
    storefront.href,
  );

  return (
    <>
      <StoreHeader storefront={storefront} alternates={alternates} />
      <Main
        id={MAIN_CONTENT_ID}
        className="flex flex-1 flex-col bg-(--s-background)"
      >
        <div className="mx-auto flex w-full max-w-360 flex-1 flex-col gap-6 px-4 pt-6 pb-12 md:gap-10 md:px-6 md:pt-10 md:pb-24 lg:px-12">
          <div className="flex flex-col gap-4 md:gap-5">
            <h1 className="s-heading text-[22px]/7 text-(--s-foreground) md:text-[32px]/10 rtl:md:text-[30px]/11">
              {t("store.searchTitle")}
            </h1>
            <SearchForm
              action={storefront.href(searchPath)}
              label={t("store.searchLabel")}
              placeholder={t("store.searchPlaceholder")}
              submitLabel={t("store.search")}
              maxLength={maxSearchLength}
            />
          </div>
          <Suspense fallback={<StoreCatalogSkeleton count={2} />}>
            <SearchResults
              storefront={storefront}
              searchParams={searchParams}
              t={t}
            />
          </Suspense>
        </div>
      </Main>
    </>
  );
}

interface SearchResultsProps {
  storefront: Storefront;
  searchParams: SearchPageProps["searchParams"];
  t: Translator;
}

async function SearchResults({
  storefront,
  searchParams,
  t,
}: SearchResultsProps) {
  const params = await searchParams;
  if (storefront.isDefaultLocalePrefixed) {
    const query = new URLSearchParams();
    const q = normalizeSearch(params.q);
    if (q) query.set("q", q);
    const search = query.toString();
    permanentRedirect(
      `${storefront.href(searchPath)}${search ? `?${search}` : ""}`,
    );
  }

  const query = normalizeSearch(params.q);
  const { store } = storefront;
  const [products, collections] = await Promise.all([
    query ? searchStore(store, storefront.locale, query) : [],
    getStoreCollections(store, storefront.locale),
  ]);

  const browse = (
    <CollectionNav
      storefront={storefront}
      collections={collections}
      label={t("store.collections")}
      allLabel={t("store.allProducts")}
    />
  );

  if (!query || products.length === 0) {
    return (
      <section
        aria-labelledby="search-status"
        className="flex flex-col gap-5 rounded-(--s-radius-tile) border border-dashed border-(--s-line) p-6 md:gap-6 md:p-8"
      >
        <div className="flex flex-col gap-1.5">
          <h2
            id="search-status"
            className="text-base/6 font-medium wrap-anywhere text-(--s-foreground)"
          >
            {query
              ? t("store.searchNoResults", { query })
              : t("store.searchPrompt")}
          </h2>
          {query ? (
            <p className="text-sm/5 text-(--s-soft)">
              {t("store.searchNoResultsHint")}
            </p>
          ) : null}
        </div>
        {collections.length > 0 ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm/5 text-(--s-soft)">
              {t("store.browseCollections")}
            </p>
            {browse}
          </div>
        ) : null}
      </section>
    );
  }

  const countLabel =
    products.length === 1
      ? t("store.searchResultsOne", { count: 1 })
      : t("store.searchResultsMany", { count: products.length });
  const catalog = {
    heading: t("store.searchResultsFor", { query }),
    countLabel,
    items: getCatalogItems(storefront, products, t),
    sortLabels: { ...getSortLabels(t), featured: t("store.sortRelevance") },
  };

  return (
    <section aria-labelledby="catalog-heading">
      <Suspense fallback={<StoreCatalogFallback {...catalog} />}>
        <StoreCatalog {...catalog} />
      </Suspense>
    </section>
  );
}
