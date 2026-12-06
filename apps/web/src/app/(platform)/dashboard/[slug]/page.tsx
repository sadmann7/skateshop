import type { Metadata } from "next";

import { getStoreOverview } from "@skateshop/db/overview";
import { headers } from "next/headers";

import { getDb } from "@/lib/db";
import { requireOwnerStore } from "@/lib/owner-store";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import { OverviewDashboard } from "./overview-dashboard";
import { SetupChecklist } from "./setup-checklist";

export const metadata: Metadata = { title: "Overview" };

export default async function StoreOverviewPage({
  params,
}: PageProps<"/dashboard/[slug]">) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  const [overview, requestHeaders] = await Promise.all([
    getStoreOverview(getDb(), store),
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
