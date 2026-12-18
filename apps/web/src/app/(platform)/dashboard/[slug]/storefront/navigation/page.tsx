import type { Metadata } from "next";

import { getOwnerNavigation } from "@skateshop/db/navigation";
import { Main } from "@skateshop/ui/components/main";
import { headers } from "next/headers";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { getStoreLanguages } from "@/lib/locales";
import { requireStoreAccess } from "@/lib/store-access";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import { Skeleton } from "../../skeleton";
import { NavigationEditor } from "./navigation-editor";

export const metadata: Metadata = { title: "Navigation" };

type NavigationPageParams =
  PageProps<"/dashboard/[slug]/storefront/navigation">["params"];

export default function StorefrontNavigationPage({
  params,
}: PageProps<"/dashboard/[slug]/storefront/navigation">) {
  return (
    <Main className="flex min-w-0 flex-1">
      <Suspense
        fallback={
          <div aria-busy="true" className="flex min-w-0 flex-1 flex-col">
            <div className="hidden h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-6 md:flex">
              <Skeleton className="h-5 w-24" />
              <div className="flex items-center gap-2">
                <Skeleton className="h-8 w-28 rounded-md" />
                <Skeleton className="h-8 w-18 rounded-md" />
              </div>
            </div>
            <div className="flex w-full max-w-190 flex-col gap-3 px-4 pt-3 pb-6 md:px-6 md:py-5">
              <div className="flex h-9 items-center gap-4 border-b border-border">
                <Skeleton className="h-4 w-14" />
                <Skeleton className="h-4 w-16" />
              </div>
              <div className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-[0_0_0_1px_oklch(0_0_0/8%)] dark:shadow-[inset_0_0_0_1px_oklch(1_0_0/8%)]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-col gap-1">
                    <Skeleton className="h-4.5 w-28" />
                    <Skeleton className="h-4 w-60 max-w-full" />
                  </div>
                  <Skeleton className="h-8 w-20 rounded-md" />
                </div>
                <div className="flex flex-col gap-1.5">
                  {Array.from({ length: 3 }).map((_, index) => (
                    <Skeleton key={index} className="h-10 w-full rounded-md" />
                  ))}
                </div>
              </div>
              <div className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-[0_0_0_1px_oklch(0_0_0/8%)] dark:shadow-[inset_0_0_0_1px_oklch(1_0_0/8%)]">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-col gap-1">
                    <Skeleton className="h-4.5 w-16" />
                    <Skeleton className="h-4 w-56 max-w-full" />
                  </div>
                  <Skeleton className="h-8 w-26 rounded-md" />
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Skeleton className="h-24 w-full rounded-lg sm:h-52" />
                  <Skeleton className="h-18 w-full rounded-lg sm:h-52" />
                  <Skeleton className="h-14 w-full rounded-lg sm:h-52" />
                </div>
              </div>
              <div className="flex flex-col gap-3 rounded-lg bg-card p-4 shadow-[0_0_0_1px_oklch(0_0_0/8%)] dark:shadow-[inset_0_0_0_1px_oklch(1_0_0/8%)]">
                <div className="flex flex-col gap-1">
                  <Skeleton className="h-4.5 w-24" />
                  <Skeleton className="h-4 w-52 max-w-full" />
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {Array.from({ length: 4 }).map((_, index) => (
                    <Skeleton key={index} className="h-9 w-full rounded-lg" />
                  ))}
                </div>
              </div>
            </div>
          </div>
        }
      >
        <NavigationLoader params={params} />
      </Suspense>
    </Main>
  );
}

async function NavigationLoader({ params }: { params: NavigationPageParams }) {
  const { slug } = await params;
  const store = await requireStoreAccess(slug, "storefront");
  const db = await getDb();
  const [navigation, requestHeaders] = await Promise.all([
    getOwnerNavigation(db, store.id, store.defaultLocale),
    headers(),
  ]);
  const host = requestHeaders.get("host") ?? "";
  const storeUrl = getStoreUrl(store, host, getRootDomain());
  const languages = getStoreLanguages(store);

  return (
    <>
      <div className="flex min-w-0 flex-1 flex-col">
        <NavigationEditor
          slug={slug}
          storeUrl={storeUrl}
          languages={languages}
          initial={navigation}
        />
      </div>
    </>
  );
}
