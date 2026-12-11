import type { Metadata } from "next";

import { Suspense } from "react";

import { isLocale, type Locale } from "@/lib/locales";
import { requireOwnerStore } from "@/lib/owner-store";

import { Skeleton } from "../skeleton";
import { StyleEditor } from "./style-editor";

export const metadata: Metadata = { title: "Storefront" };

type StorefrontParams = PageProps<"/dashboard/[slug]/storefront">["params"];

export default function StorefrontPage({
  params,
}: PageProps<"/dashboard/[slug]/storefront">) {
  return (
    <main className="flex min-w-0 flex-1">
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
  );
}
