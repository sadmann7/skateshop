import type { Metadata } from "next";

import { headers } from "next/headers";
import { Suspense } from "react";

import { isLocale, type Locale } from "@/lib/locales";
import { requireOwnerStore } from "@/lib/owner-store";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import { Skeleton } from "../skeleton";
import {
  StorefrontSubnavDesktop,
  StorefrontSubnavMobile,
} from "./storefront-subnav";
import { StyleEditor } from "./style-editor";

export const metadata: Metadata = { title: "Storefront" };

type StorefrontParams = PageProps<"/dashboard/[slug]/storefront">["params"];

export default function StorefrontPage({
  params,
}: PageProps<"/dashboard/[slug]/storefront">) {
  return (
    <main className="-mx-4 -my-5 flex min-h-[calc(100svh-3.5rem)] sm:-mx-6 md:-mx-10 md:-my-7 md:min-h-svh">
      <Suspense
        fallback={
          <div className="flex flex-1 p-5">
            <Skeleton className="h-96 w-full max-w-110 rounded-lg" />
          </div>
        }
      >
        <StorefrontEditor params={params} />
      </Suspense>
    </main>
  );
}

async function StorefrontEditor({ params }: { params: StorefrontParams }) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  const host = (await headers()).get("host") ?? "";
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
      <div className="flex min-w-0 flex-1 flex-col">
        <StorefrontSubnavMobile slug={slug} />
        <StyleEditor
          slug={slug}
          storePath={`/s/${store.slug}`}
          defaultLocale={defaultLocale}
          locales={locales}
          initialValues={{
            accentColor: store.accentColor,
            style: store.style,
            colorMode: store.colorMode,
            accentStrength: store.accentStrength,
            headingFont: store.headingFont,
            bodyFont: store.bodyFont,
          }}
        />
      </div>
    </>
  );
}
