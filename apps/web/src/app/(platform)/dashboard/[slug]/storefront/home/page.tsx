import type { Metadata } from "next";

import {
  listOwnerStoreSections,
  listSectionProductOptions,
} from "@skateshop/db/sections";
import { Main } from "@skateshop/ui/components/main";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { isLocale, type Locale } from "@/lib/locales";
import { requireStoreAccess } from "@/lib/store-access";

import { Skeleton } from "../../skeleton";
import { HomeSectionsEditor } from "./home-sections-editor";

export const metadata: Metadata = { title: "Home page" };

type HomeSectionsParams =
  PageProps<"/dashboard/[slug]/storefront/home">["params"];

export default function HomeSectionsPage({
  params,
}: PageProps<"/dashboard/[slug]/storefront/home">) {
  return (
    <Main className="flex min-w-0 flex-1">
      <Suspense
        fallback={
          <div aria-busy="true" className="flex min-w-0 flex-1">
            <div className="flex w-full min-w-0 flex-col lg:w-95 lg:shrink-0 lg:border-e lg:border-border lg:bg-card">
              <div className="flex h-13 shrink-0 items-center justify-between border-b border-border px-4">
                <Skeleton className="h-5 w-20" />
                <Skeleton className="h-8 w-26 rounded-md" />
              </div>
              <div className="flex flex-col gap-0.5 p-2">
                {Array.from({ length: 5 }).map((_, index) => (
                  <div
                    key={index}
                    className="flex min-h-12 items-center gap-2 rounded-md ps-1 pe-2"
                  >
                    <Skeleton className="size-7 shrink-0 rounded-sm" />
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <Skeleton className="h-4 w-32" />
                      <Skeleton className="h-3.5 w-44" />
                    </div>
                  </div>
                ))}
              </div>
            </div>
            <div className="hidden min-w-0 flex-1 lg:flex">
              <div className="sticky top-14 flex h-[calc(100svh-3.5rem)] w-full flex-col p-5">
                <Skeleton className="min-h-0 flex-1 rounded-lg" />
              </div>
            </div>
          </div>
        }
      >
        <HomeSectionsContent params={params} />
      </Suspense>
    </Main>
  );
}

async function HomeSectionsContent({ params }: { params: HomeSectionsParams }) {
  const { slug } = await params;
  const store = await requireStoreAccess(slug, "storefront");
  const db = await getDb();
  const [sections, productOptions] = await Promise.all([
    listOwnerStoreSections(db, store),
    listSectionProductOptions(db, store),
  ]);

  const defaultLocale = isLocale(store.defaultLocale)
    ? store.defaultLocale
    : "en";
  const locales = [
    defaultLocale,
    ...store.locales.filter(
      (locale): locale is Locale =>
        isLocale(locale) && locale !== defaultLocale,
    ),
  ];

  return (
    <HomeSectionsEditor
      slug={slug}
      storeName={store.name}
      storeDescription={store.description}
      storePath={`/s/${store.slug}`}
      colorMode={store.colorMode}
      defaultLocale={defaultLocale}
      locales={locales}
      initialSections={sections}
      productOptions={productOptions}
      activeProductCount={
        productOptions.filter((option) => option.status === "active").length
      }
    />
  );
}
