import type { Metadata } from "next";

import { getOwnerNavigation } from "@skateshop/db/navigation";
import { headers } from "next/headers";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { getStoreLanguages } from "@/lib/locales";
import { requireOwnerStore } from "@/lib/owner-store";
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
    <main className="flex min-w-0 flex-1">
      <Suspense
        fallback={
          <div className="flex max-w-190 flex-1 flex-col gap-3 p-6">
            <Skeleton className="h-56 w-full rounded-lg" />
            <Skeleton className="h-56 w-full rounded-lg" />
            <Skeleton className="h-44 w-full rounded-lg" />
          </div>
        }
      >
        <NavigationLoader params={params} />
      </Suspense>
    </main>
  );
}

async function NavigationLoader({ params }: { params: NavigationPageParams }) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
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
