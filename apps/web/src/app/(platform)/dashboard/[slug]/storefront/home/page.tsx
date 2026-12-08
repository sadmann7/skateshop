import type { Metadata } from "next";

import {
  listOwnerStoreSections,
  listSectionProductOptions,
} from "@skateshop/db/sections";
import { headers } from "next/headers";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { isLocale, type Locale } from "@/lib/locales";
import { requireOwnerStore } from "@/lib/owner-store";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import { Skeleton } from "../../skeleton";
import { StorefrontSubnavDesktop } from "../storefront-subnav";
import { HomeSectionsEditor } from "./home-sections-editor";

export const metadata: Metadata = { title: "Home page" };

type HomeSectionsParams =
  PageProps<"/dashboard/[slug]/storefront/home">["params"];

export default function HomeSectionsPage({
  params,
}: PageProps<"/dashboard/[slug]/storefront/home">) {
  return (
    <main className="-mx-4 -my-5 flex min-h-[calc(100svh-3.5rem)] sm:-mx-6 md:-mx-10 md:-my-7 md:min-h-svh">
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
  const [sections, productOptions, host] = await Promise.all([
    listOwnerStoreSections(db, store),
    listSectionProductOptions(db, store),
    headers().then((h) => h.get("host") ?? ""),
  ]);

  const storeUrl = getStoreUrl(store.slug, host, getRootDomain());
  const storeHost = storeUrl.replace(/^https?:\/\//, "");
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
    <>
      <StorefrontSubnavDesktop
        slug={slug}
        storeUrl={storeUrl}
        storeHost={storeHost}
      />
      <HomeSectionsEditor
        slug={slug}
        storeName={store.name}
        storeDescription={store.description}
        storeUrl={storeUrl}
        defaultLocale={defaultLocale}
        locales={locales}
        initialSections={sections}
        productOptions={productOptions}
        activeProductCount={
          productOptions.filter((option) => option.status === "active").length
        }
      />
    </>
  );
}
