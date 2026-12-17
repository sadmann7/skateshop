import type { Metadata } from "next";

import { getStoreOverview } from "@skateshop/db/overview";
import { listStorePolicies } from "@skateshop/db/policies";
import { canStoreRole } from "@skateshop/db/store-roles";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { salesRangeParser } from "@/lib/sales-range";
import { requireStoreMember } from "@/lib/store-access";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";
import { parseTimeZone, timeZoneCookie } from "@/lib/time-zone";

import {
  OverviewDashboard,
  OverviewDashboardSkeleton,
} from "./overview-dashboard";
import { SetupChecklist } from "./setup-checklist";

export const metadata: Metadata = { title: "Overview" };

export default function StoreOverviewPage({
  params,
  searchParams,
}: PageProps<"/dashboard/[slug]">) {
  return (
    <Suspense fallback={<OverviewDashboardSkeleton />}>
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
  const store = await requireStoreMember(slug);
  if (!canStoreRole(store.role, "overview")) {
    redirect(`/dashboard/${slug}/orders`);
  }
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
