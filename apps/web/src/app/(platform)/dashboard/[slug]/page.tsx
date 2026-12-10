import type { Metadata } from "next";

import { getStoreOverview } from "@skateshop/db/overview";
import { listStorePolicies } from "@skateshop/db/policies";
import { cookies, headers } from "next/headers";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { requireOwnerStore } from "@/lib/owner-store";
import { salesRangeParser } from "@/lib/sales-range";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";
import { parseTimeZone, timeZoneCookie } from "@/lib/time-zone";

import { OverviewDashboard } from "./overview-dashboard";
import { SetupChecklist } from "./setup-checklist";
import { Skeleton } from "./skeleton";

export const metadata: Metadata = { title: "Overview" };

export default function StoreOverviewPage({
  params,
  searchParams,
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
          <div className="grid gap-6 lg:grid-cols-3">
            <Skeleton className="h-64 rounded-xl lg:col-span-2" />
            <Skeleton className="h-64 rounded-xl" />
          </div>
        </main>
      }
    >
      <StoreOverview params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function StoreOverview({
  params,
  searchParams,
}: PageProps<"/dashboard/[slug]">) {
  const [{ slug }, search] = await Promise.all([params, searchParams]);
  const range = salesRangeParser.parseServerSide(search.range);
  const store = await requireOwnerStore(slug);
  const [db, cookieStore] = await Promise.all([getDb(), cookies()]);
  const timeZone = parseTimeZone(cookieStore.get(timeZoneCookie)?.value);
  const [overview, policies, requestHeaders] = await Promise.all([
    getStoreOverview(db, store, { range, timeZone }),
    listStorePolicies(db, store.id, store.defaultLocale),
    headers(),
  ]);

  const host = requestHeaders.get("host") ?? "";
  const storeUrl = getStoreUrl(store, host, getRootDomain());
  const storeHost = storeUrl.replace(/^https?:\/\//, "");

  const isSettingUp =
    (!store.canAcceptPayments ||
      overview.activeProductCount === 0 ||
      policies.some((policy) => policy.status !== "published")) &&
    overview.totalPaidOrders === 0;

  if (isSettingUp) {
    return (
      <SetupChecklist
        store={store}
        policies={policies}
        storeUrl={storeUrl}
        storeHost={storeHost}
        productCount={overview.productCount}
        activeProductCount={overview.activeProductCount}
      />
    );
  }

  return (
    <OverviewDashboard
      store={store}
      storeUrl={storeUrl}
      overview={overview}
      timeZone={timeZone}
    />
  );
}
