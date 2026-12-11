import type { Metadata } from "next";

import {
  listOwnerStoreSections,
  listSectionProductOptions,
} from "@skateshop/db/sections";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { isLocale, type Locale } from "@/lib/locales";
import { requireOwnerStore } from "@/lib/owner-store";

import { Skeleton } from "../../skeleton";
import { HomeSectionsEditor } from "./home-sections-editor";

export const metadata: Metadata = { title: "Home page" };

type HomeSectionsParams =
  PageProps<"/dashboard/[slug]/storefront/home">["params"];

export default function HomeSectionsPage({
  params,
}: PageProps<"/dashboard/[slug]/storefront/home">) {
  return (
    <main className="flex min-w-0 flex-1">
      <Suspense
        fallback={
          <div className="flex flex-1 gap-4 p-5">
            <Skeleton className="h-96 w-full max-w-105 rounded-lg" />
            <Skeleton className="hidden h-96 flex-1 rounded-lg lg:block" />
          </div>
        }
      >
        <HomeSectionsContent params={params} />
      </Suspense>
    </main>
  );
}

async function HomeSectionsContent({ params }: { params: HomeSectionsParams }) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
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
