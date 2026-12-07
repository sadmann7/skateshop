import type { Metadata } from "next";

import { getStoreOverview } from "@skateshop/db/overview";
import { headers } from "next/headers";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { requireOwnerStore } from "@/lib/owner-store";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import { OverviewDashboard } from "./overview-dashboard";
import { SetupChecklist } from "./setup-checklist";
import { Skeleton } from "./skeleton";

export const metadata: Metadata = { title: "Overview" };

export default function StoreOverviewPage({
  params,
}: PageProps<"/dashboard/[slug]">) {
  return (
    <Suspense
      fallback={
        <main
          aria-busy="true"
          className="mx-auto flex w-full max-w-5xl flex-col gap-6 md:gap-8"
        >
          <Skeleton className="h-7 w-40" />
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Skeleton className="h-28 rounded-xl" />
            <Skeleton className="h-28 rounded-xl" />
            <Skeleton className="h-28 rounded-xl" />
            <Skeleton className="h-28 rounded-xl" />
          </div>
          <Skeleton className="h-64 rounded-xl" />
        </main>
      }
    >
      <StoreOverview params={params} />
    </Suspense>
  );
}

async function StoreOverview({
  params,
}: Pick<PageProps<"/dashboard/[slug]">, "params">) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  const db = await getDb();
  const [overview, requestHeaders] = await Promise.all([
    getStoreOverview(db, store),
    headers(),
  ]);

  const host = requestHeaders.get("host") ?? "";
  const storeUrl = getStoreUrl(store.slug, host, getRootDomain());
  const storeHost = storeUrl.replace(/^https?:\/\//, "");

  const isSettingUp =
    (!store.canAcceptPayments || overview.activeProductCount === 0) &&
    overview.totalPaidOrders === 0;

  if (isSettingUp) {
    return (
      <SetupChecklist
        store={store}
        storeUrl={storeUrl}
        storeHost={storeHost}
        productCount={overview.productCount}
        activeProductCount={overview.activeProductCount}
      />
    );
  }

  return (
    <OverviewDashboard store={store} storeUrl={storeUrl} overview={overview} />
  );
}
