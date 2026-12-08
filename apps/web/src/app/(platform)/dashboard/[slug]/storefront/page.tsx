import type { Metadata } from "next";

import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";

import { isLocale, type Locale } from "@/lib/locales";
import { requireOwnerStore } from "@/lib/owner-store";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import { Skeleton } from "../skeleton";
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
      <nav
        aria-label="Storefront"
        className="sticky top-0 hidden h-svh w-46 shrink-0 flex-col gap-0.5 border-e border-border bg-card px-3 py-4 xl:flex"
      >
        <p
          aria-hidden="true"
          className="px-2 pb-2 text-base/6 font-medium tracking-[-0.012em]"
        >
          Storefront
        </p>
        <Link
          href={`/dashboard/${slug}/storefront`}
          aria-current="page"
          className="flex h-7 items-center rounded-md bg-secondary px-2 text-[13px]/7 font-medium focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          Style
        </Link>
        <a
          href={storeUrl}
          target="_blank"
          rel="noreferrer"
          className="mt-3 truncate border-t border-border px-2 py-2.5 text-xs/4 text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          {storeHost} ↗
        </a>
      </nav>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-col gap-3 px-4 pt-5 pb-1 lg:sr-only">
          <h1 className="text-xl/7 font-medium tracking-[-0.012em]">
            Storefront
          </h1>
          <div className="flex gap-1.5 overflow-x-auto">
            <span
              aria-current="page"
              className="flex h-7 shrink-0 items-center rounded-full bg-secondary px-2.5 text-xs/7 font-medium whitespace-nowrap shadow-[0_0_0_1px_rgb(0_0_0/8%)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/8%)]"
            >
              Style
            </span>
          </div>
        </div>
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
