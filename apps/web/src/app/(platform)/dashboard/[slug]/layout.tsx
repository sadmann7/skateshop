import { currentUser } from "@clerk/nextjs/server";
import {
  getStoreSidebarCounts,
  listMemberStores,
  maxStoresPerOwner,
} from "@skateshop/db/dashboard";
import { headers } from "next/headers";
import { cache, Suspense } from "react";

import { getAccountSummary } from "@/lib/account";
import { getDb } from "@/lib/db";
import { requireStoreMember } from "@/lib/store-access";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import { AccountMenu } from "./account-menu";
import { CommandMenu, CommandMenuTrigger } from "./command-menu";
import {
  type DashboardAccount,
  DashboardShell,
  MobileNav,
} from "./dashboard-shell";
import { Skeleton } from "./skeleton";
import { StoreNav } from "./store-nav";
import { StoreSwitcher, type SwitcherStore } from "./store-switcher";

type SlugParams = LayoutProps<"/dashboard/[slug]">["params"];

function toSwitcherStore(item: SwitcherStore): SwitcherStore {
  return {
    id: item.id,
    slug: item.slug,
    name: item.name,
    canAcceptPayments: item.canAcceptPayments,
    logo: item.logo,
    accentColor: item.accentColor,
    baseColor: item.baseColor,
  };
}

const getAccount = cache(async (): Promise<DashboardAccount> => {
  return getAccountSummary(await currentUser());
});

const getStoreChrome = cache(async (slug: string) => {
  const store = await requireStoreMember(slug);
  const db = await getDb();

  const [stores, counts, requestHeaders] = await Promise.all([
    listMemberStores(db, store.userId),
    getStoreSidebarCounts(db, store.id),
    headers(),
  ]);

  const host = requestHeaders.get("host") ?? "";
  const storeUrl = getStoreUrl(store, host, getRootDomain());

  return {
    currentStore: toSwitcherStore(store),
    stores: stores.map(toSwitcherStore),
    role: store.role,
    canCreateStore:
      stores.filter((item) => item.role === "owner").length < maxStoresPerOwner,
    storeUrl,
    storeHost: storeUrl.replace(/^https?:\/\//, ""),
    counts: {
      productCount: counts.productCount,
      collectionCount: counts.collectionCount,
      orderCount: counts.paidOrderCount,
    },
  };
});

async function StoreSidebar({ params }: { params: SlugParams }) {
  const { slug } = await params;
  const chrome = await getStoreChrome(slug);

  return (
    <>
      <StoreSwitcher
        currentStore={chrome.currentStore}
        currentHost={chrome.storeHost}
        stores={chrome.stores}
        canCreateStore={chrome.canCreateStore}
        variant="desktop"
      />
      <div className="flex flex-col gap-0.5">
        <CommandMenuTrigger variant="desktop" />
        <StoreNav
          slug={chrome.currentStore.slug}
          role={chrome.role}
          canAcceptPayments={chrome.currentStore.canAcceptPayments}
          counts={chrome.counts}
        />
      </div>
    </>
  );
}

async function MobileStoreHeader({ params }: { params: SlugParams }) {
  const { slug } = await params;
  const [chrome, account] = await Promise.all([
    getStoreChrome(slug),
    getAccount(),
  ]);

  return (
    <>
      <StoreSwitcher
        currentStore={chrome.currentStore}
        currentHost={chrome.storeHost}
        stores={chrome.stores}
        canCreateStore={chrome.canCreateStore}
        variant="mobile"
      />
      <div className="flex shrink-0 items-center gap-1">
        <CommandMenuTrigger variant="mobile" />
        <MobileNav {...chrome} account={account} />
      </div>
    </>
  );
}

async function StoreCommandMenu({ params }: { params: SlugParams }) {
  const { slug } = await params;
  const chrome = await getStoreChrome(slug);

  return (
    <CommandMenu
      currentStore={chrome.currentStore}
      stores={chrome.stores}
      canCreateStore={chrome.canCreateStore}
      storeUrl={chrome.storeUrl}
      counts={chrome.counts}
      role={chrome.role}
    />
  );
}

async function SidebarAccountMenu() {
  const account = await getAccount();

  return <AccountMenu account={account} />;
}

export default function StoreDashboardLayout({
  children,
  params,
}: LayoutProps<"/dashboard/[slug]">) {
  return (
    <DashboardShell
      sidebar={
        <Suspense
          fallback={
            <>
              <Skeleton className="h-12 rounded-[10px]" />
              <div className="flex flex-col gap-0.5">
                {Array.from({ length: 13 }).map((_, index) => (
                  <Skeleton key={index} className="h-8 rounded-lg" />
                ))}
              </div>
            </>
          }
        >
          <StoreSidebar params={params} />
        </Suspense>
      }
      account={
        <Suspense
          fallback={
            <div className="flex h-11 items-center gap-2.5 px-2">
              <Skeleton className="size-7 shrink-0 rounded-full" />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <Skeleton className="h-3 w-24" />
                <Skeleton className="h-3 w-32" />
              </div>
            </div>
          }
        >
          <SidebarAccountMenu />
        </Suspense>
      }
      commandMenu={
        <Suspense>
          <StoreCommandMenu params={params} />
        </Suspense>
      }
      mobileHeader={
        <Suspense
          fallback={
            <>
              <Skeleton className="h-8 w-40 rounded-lg" />
              <div className="flex shrink-0 items-center gap-1">
                <Skeleton className="size-8 rounded-lg" />
                <Skeleton className="size-8 rounded-lg" />
              </div>
            </>
          }
        >
          <MobileStoreHeader params={params} />
        </Suspense>
      }
    >
      {children}
    </DashboardShell>
  );
}
