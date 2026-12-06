import type { Metadata } from "next";

import { getStoreSidebarCounts } from "@skateshop/db/dashboard";
import { headers } from "next/headers";

import { getDb } from "@/lib/db";
import { requireOwnerStore } from "@/lib/owner-store";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import { SetupChecklist } from "./setup-checklist";

export const metadata: Metadata = { title: "Overview" };

export default async function StoreOverviewPage({
  params,
}: PageProps<"/dashboard/[slug]">) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  const [counts, requestHeaders] = await Promise.all([
    getStoreSidebarCounts(getDb(), store.id),
    headers(),
  ]);

  const host = requestHeaders.get("host") ?? "";
  const storeUrl = getStoreUrl(store.slug, host, getRootDomain());
  const storeHost = storeUrl.replace(/^https?:\/\//, "");

  return (
    <SetupChecklist
      store={store}
      storeUrl={storeUrl}
      storeHost={storeHost}
      productCount={counts.productCount}
      activeProductCount={counts.activeProductCount}
    />
  );
}
