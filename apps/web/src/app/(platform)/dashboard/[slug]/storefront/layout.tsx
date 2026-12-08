import { headers } from "next/headers";
import { Suspense } from "react";

import { requireOwnerStore } from "@/lib/owner-store";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import { Skeleton } from "../skeleton";
import { StorefrontMobileTabs, StorefrontSidebarNav } from "./storefront-nav";

type StorefrontLayoutParams =
  LayoutProps<"/dashboard/[slug]/storefront">["params"];

async function StorefrontSidebar({
  params,
}: {
  params: StorefrontLayoutParams;
}) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  const host = (await headers()).get("host") ?? "";
  const storeUrl = getStoreUrl(store.slug, host, getRootDomain());
  const storeHost = storeUrl.replace(/^https?:\/\//, "");

  return (
    <StorefrontSidebarNav
      slug={slug}
      storeUrl={storeUrl}
      storeHost={storeHost}
    />
  );
}

async function StorefrontTabsHeader({
  params,
}: {
  params: StorefrontLayoutParams;
}) {
  const { slug } = await params;
  return <StorefrontMobileTabs slug={slug} />;
}

export default function StorefrontLayout({
  children,
  params,
}: LayoutProps<"/dashboard/[slug]/storefront">) {
  return (
    <main className="-mx-4 -my-5 flex min-h-[calc(100svh-3.5rem)] sm:-mx-6 md:-mx-10 md:-my-7 md:min-h-svh">
      <Suspense
        fallback={
          <div className="hidden w-46 shrink-0 flex-col gap-2 border-e border-border bg-card px-3 py-4 xl:flex">
            <Skeleton className="h-6 w-24" />
            <Skeleton className="h-7 w-full" />
            <Skeleton className="h-7 w-full" />
            <Skeleton className="h-7 w-full" />
          </div>
        }
      >
        <StorefrontSidebar params={params} />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">
        <Suspense fallback={null}>
          <StorefrontTabsHeader params={params} />
        </Suspense>
        {children}
      </div>
    </main>
  );
}
