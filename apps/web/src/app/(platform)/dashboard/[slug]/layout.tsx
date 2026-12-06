import { auth, currentUser } from "@clerk/nextjs/server";
import {
  getStoreSidebarCounts,
  listOwnerStores,
  maxStoresPerOwner,
} from "@skateshop/db/dashboard";
import { headers } from "next/headers";

import { getDb } from "@/lib/db";
import { requireOwnerStore } from "@/lib/owner-store";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import { type DashboardAccount, DashboardShell } from "./dashboard-shell";

function getInitials(name: string, email: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ""}${parts.at(-1)?.[0] ?? ""}`.toUpperCase();
  }
  const source = parts[0] || email || "A";
  return source.slice(0, 2).toUpperCase();
}

export default async function StoreDashboardLayout({
  children,
  params,
}: LayoutProps<"/dashboard/[slug]">) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  const { userId } = await auth();
  const db = getDb();

  const [stores, counts, user, requestHeaders] = await Promise.all([
    userId ? listOwnerStores(db, userId) : Promise.resolve([store]),
    getStoreSidebarCounts(db, store.id),
    currentUser(),
    headers(),
  ]);

  const host = requestHeaders.get("host") ?? "";
  const storeUrl = getStoreUrl(store.slug, host, getRootDomain());
  const storeHost = storeUrl.replace(/^https?:\/\//, "");

  const email = user?.primaryEmailAddress?.emailAddress ?? "";
  const fullName =
    user?.fullName?.trim() ||
    [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim() ||
    email ||
    "Account";
  const account: DashboardAccount = {
    name: fullName,
    email,
    initials: getInitials(fullName, email),
  };

  return (
    <DashboardShell
      currentStore={{
        id: store.id,
        slug: store.slug,
        name: store.name,
        canAcceptPayments: store.canAcceptPayments,
      }}
      stores={stores.map((item) => ({
        id: item.id,
        slug: item.slug,
        name: item.name,
        canAcceptPayments: item.canAcceptPayments,
      }))}
      canCreateStore={stores.length < maxStoresPerOwner}
      storeUrl={storeUrl}
      storeHost={storeHost}
      counts={{
        productCount: counts.productCount,
        orderCount: counts.paidOrderCount,
      }}
      account={account}
    >
      {children}
    </DashboardShell>
  );
}
