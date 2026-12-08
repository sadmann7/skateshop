import type { Metadata } from "next";

import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import Link from "next/link";
import { notFound, permanentRedirect, redirect } from "next/navigation";
import { Suspense } from "react";

import { StoreHeader } from "@/components/store-header";
import { getAlternates } from "@/lib/alternates";
import { getCurrentStorefront } from "@/lib/current-storefront";
import { getTranslator } from "@/lib/i18n";
import { getTextLanguage } from "@/lib/locales";
import {
  collectionPath,
  getStoreCollectionBySlug,
  getStoreCollections,
  mapLocalePaths,
} from "@/lib/storefront";
import { decodeSegment } from "@/lib/tenancy";

import { CollectionNav } from "../../collection-nav";
import {
  getCatalogItems,
  getProductCountLabel,
  getSortLabels,
} from "../../product-grid";
import { StoreCatalog, StoreCatalogFallback } from "../../store-catalog";

type CollectionPageProps =
  PageProps<"/s/[slug]/[locale]/collections/[collection]">;

async function loadCollection(params: CollectionPageProps["params"]) {
  const { collection } = await params;
  const collectionSlug = decodeSegment(collection);
  const storefront = await getCurrentStorefront();
  if (!storefront) notFound();

  const storeCollection = await getStoreCollectionBySlug(
    storefront.store,
    storefront.locale,
    collectionSlug,
  );
  if (!storeCollection) notFound();

  const localePaths = Object.fromEntries(
    storefront.locales.flatMap((alternateLocale) => {
      const alternateSlug = storeCollection.slugs[alternateLocale];
      return alternateSlug
        ? [[alternateLocale, collectionPath(alternateSlug)]]
        : [];
    }),
  );

  return {
    storefront,
    collection: storeCollection,
    localePaths,
    requestedSlug: collectionSlug,
  };
}

export async function generateMetadata({
  params,
}: CollectionPageProps): Promise<Metadata> {
  const { storefront, collection, localePaths } = await loadCollection(params);

  return {
    title: collection.name,
    description: collection.description,
    alternates: getAlternates(
      mapLocalePaths(localePaths, storefront.canonicalHref),
      storefront.locale,
      storefront.store.defaultLocale,
    ),
    openGraph: {
      siteName: storefront.store.name,
      title: collection.name,
      description: collection.description ?? undefined,
      type: "website",
    },
  };
}

export const instant = false;

const placeholderCollectionSlug = "_placeholder";

// A listed collection lets the page read params outside Suspense, so other
// collections render on request and can still answer 404 or 308.
export function generateStaticParams() {
  return [{ collection: placeholderCollectionSlug }];
}

export default async function CollectionPage({ params }: CollectionPageProps) {
  const { storefront, collection, localePaths, requestedSlug } =
    await loadCollection(params);
  const canonical = storefront.href(collectionPath(collection.slug));
  if (storefront.isDefaultLocalePrefixed) redirect(canonical);
  if (requestedSlug !== collection.slug) permanentRedirect(canonical);

  const { store } = storefront;
  const t = getTranslator(storefront.locale);
  const collections = await getStoreCollections(store, storefront.locale);
  const alternates = mapLocalePaths(localePaths, storefront.href);
  const catalogItems = getCatalogItems(storefront, collection.products, t);
  const catalog = {
    heading: collection.name,
    headingLevel: 1 as const,
    headingLanguage: getTextLanguage(collection.locale, storefront.locale),
    countLabel: getProductCountLabel(t, collection.products.length),
    items: catalogItems,
    sortLabels: getSortLabels(t),
    description: collection.description ? (
      <p
        {...getTextLanguage(collection.descriptionLocale, storefront.locale)}
        className="-mt-2 max-w-180 text-[15px]/6 text-pretty text-(--s-body) md:-mt-4 md:text-base/7"
      >
        {collection.description}
      </p>
    ) : undefined,
  };

  return (
    <>
      <StoreHeader storefront={storefront} alternates={alternates} />
      <main
        id={MAIN_CONTENT_ID}
        className="flex flex-1 flex-col bg-(--s-background)"
      >
        <section
          aria-labelledby="catalog-heading"
          className="mx-auto flex w-full max-w-360 flex-1 flex-col gap-6 px-4 pt-6 pb-12 md:gap-10 md:px-6 md:pt-10 md:pb-24 lg:px-12"
        >
          <CollectionNav
            storefront={storefront}
            collections={collections}
            currentId={collection.id}
            label={t("store.collections")}
            allLabel={t("store.allProducts")}
          />
          {catalogItems.length > 0 ? (
            <Suspense fallback={<StoreCatalogFallback {...catalog} />}>
              <StoreCatalog {...catalog} />
            </Suspense>
          ) : (
            <div className="flex flex-col gap-5 md:gap-8">
              <h1
                id="catalog-heading"
                {...getTextLanguage(collection.locale, storefront.locale)}
                className="text-[22px]/7 font-medium tracking-[-0.03em] text-(--s-foreground) md:text-[32px]/10 md:font-semibold md:tracking-normal rtl:font-semibold rtl:tracking-normal rtl:md:text-[30px]/11"
              >
                {collection.name}
              </h1>
              <div className="flex flex-col items-start gap-4 rounded-(--s-radius-tile) border border-dashed border-(--s-line) p-8">
                <p className="text-sm/5 text-(--s-soft)">
                  {t("store.collectionEmpty")}
                </p>
                <Link
                  href={storefront.href()}
                  className="text-sm/5 font-medium text-(--s-foreground) underline underline-offset-4 focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:outline-none"
                >
                  {t("store.allProducts")}
                </Link>
              </div>
            </div>
          )}
        </section>
      </main>
    </>
  );
}
