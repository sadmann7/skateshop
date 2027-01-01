import type { Metadata } from "next";

import { Main } from "@skateshop/ui/components/main";
import { Suspense } from "react";

import { isLocale, type Locale } from "@/lib/locales";
import { requireStoreAccess } from "@/lib/store-access";

import { Skeleton } from "../skeleton";
import { StyleEditor } from "./style-editor";

export const metadata: Metadata = { title: "Storefront" };

type StorefrontParams = PageProps<"/dashboard/[slug]/storefront">["params"];

export default function StorefrontPage({
  params,
}: PageProps<"/dashboard/[slug]/storefront">) {
  return (
    <Main className="flex min-w-0 flex-1">
      <Suspense
        fallback={
          <div aria-busy="true" className="flex min-w-0 flex-1">
            <div className="flex w-full min-w-0 flex-col border-border lg:w-95 lg:shrink-0 lg:border-e lg:bg-card">
              <div className="flex flex-col gap-3 px-4 pt-3 pb-5 lg:px-5 lg:py-4">
                <div className="flex flex-col gap-3.5 rounded-lg bg-card p-4 shadow-[0_0_0_1px_oklch(0_0_0/8%)] dark:shadow-[inset_0_0_0_1px_oklch(1_0_0/8%)]">
                  <div className="flex flex-col gap-0.5">
                    <div className="flex h-5 items-center">
                      <Skeleton className="h-4 w-14" />
                    </div>
                    <div className="flex flex-col">
                      <div className="flex h-5 items-center">
                        <Skeleton className="h-3.5 w-full" />
                      </div>
                      <div className="flex h-5 items-center">
                        <Skeleton className="h-3.5 w-48" />
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2">
                    {Array.from({ length: 4 }).map((_, index) => (
                      <Skeleton
                        key={index}
                        className="h-18 w-full rounded-lg"
                      />
                    ))}
                  </div>
                </div>
                <div className="flex flex-col gap-3.5 rounded-lg bg-card p-4 shadow-[0_0_0_1px_oklch(0_0_0/8%)] dark:shadow-[inset_0_0_0_1px_oklch(1_0_0/8%)]">
                  <div className="flex flex-col gap-0.5">
                    <div className="flex h-5 items-center">
                      <Skeleton className="h-4 w-16" />
                    </div>
                    <div className="flex flex-col">
                      <div className="flex h-5 items-center">
                        <Skeleton className="h-3.5 w-full" />
                      </div>
                      <div className="flex h-5 items-center">
                        <Skeleton className="h-3.5 w-56" />
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {Array.from({ length: 6 }).map((_, index) => (
                      <Skeleton key={index} className="h-15 rounded-md" />
                    ))}
                  </div>
                  <div className="flex items-center justify-between gap-2.5">
                    <Skeleton className="h-3.5 w-20" />
                    <Skeleton className="h-8 w-24 rounded-md" />
                  </div>
                  <div className="flex items-start gap-2.5">
                    <Skeleton className="size-6 shrink-0 rounded-sm" />
                    <div className="flex flex-1 flex-col">
                      <div className="flex h-4 items-center">
                        <Skeleton className="h-3 w-full" />
                      </div>
                      <div className="flex h-4 items-center">
                        <Skeleton className="h-3 w-48" />
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <div className="flex h-5 items-center">
                      <Skeleton className="h-3.5 w-16" />
                    </div>
                    <Skeleton className="h-9 w-full rounded-lg" />
                    <div className="flex h-4 items-center">
                      <Skeleton className="h-3 w-28" />
                    </div>
                  </div>
                </div>
                <div className="flex flex-col gap-3.5 rounded-lg bg-card p-4 shadow-[0_0_0_1px_oklch(0_0_0/8%)] dark:shadow-[inset_0_0_0_1px_oklch(1_0_0/8%)]">
                  <div className="flex flex-col gap-0.5">
                    <div className="flex h-5 items-center">
                      <Skeleton className="h-4 w-14" />
                    </div>
                    <div className="flex h-5 items-center">
                      <Skeleton className="h-3.5 w-52" />
                    </div>
                  </div>
                  {Array.from({ length: 2 }).map((_, index) => (
                    <div key={index} className="flex flex-col gap-1.5">
                      <div className="flex flex-col">
                        <div className="flex h-5 items-center">
                          <Skeleton className="h-3.5 w-24" />
                        </div>
                        <div className="flex h-4 items-center">
                          <Skeleton className="h-3 w-48" />
                        </div>
                      </div>
                      <Skeleton className="h-9 w-full rounded-lg" />
                      <div className="flex h-4 items-center">
                        <Skeleton className="h-3 w-28" />
                      </div>
                    </div>
                  ))}
                  <div className="flex flex-col">
                    <div className="flex h-4 items-center">
                      <Skeleton className="h-3 w-full" />
                    </div>
                    <div className="flex h-4 items-center">
                      <Skeleton className="h-3 w-36" />
                    </div>
                  </div>
                </div>
                <div className="flex flex-col gap-3.5 rounded-lg bg-card p-4 shadow-[0_0_0_1px_oklch(0_0_0/8%)] dark:shadow-[inset_0_0_0_1px_oklch(1_0_0/8%)]">
                  <div className="flex flex-col gap-0.5">
                    <div className="flex h-5 items-center">
                      <Skeleton className="h-4 w-24" />
                    </div>
                    <div className="flex h-5 items-center">
                      <Skeleton className="h-3.5 w-44" />
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Skeleton className="h-8 w-full rounded-lg" />
                    <div className="flex flex-col">
                      <div className="flex h-4 items-center">
                        <Skeleton className="h-3 w-full" />
                      </div>
                      <div className="flex h-4 items-center">
                        <Skeleton className="h-3 w-36" />
                      </div>
                    </div>
                  </div>
                </div>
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
        <StorefrontEditor params={params} />
      </Suspense>
    </Main>
  );
}

async function StorefrontEditor({ params }: { params: StorefrontParams }) {
  const { slug } = await params;
  const store = await requireStoreAccess(slug, "storefront");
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
