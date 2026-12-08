import { auth, currentUser } from "@clerk/nextjs/server";
import {
  getStoreSidebarCounts,
  listOwnerStores,
  maxStoresPerOwner,
} from "@skateshop/db/dashboard";
import { headers } from "next/headers";
import { cache, Suspense } from "react";

import { getDb } from "@/lib/db";
import { requireOwnerStore } from "@/lib/owner-store";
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

function getInitials(name: string, email: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0]?.[0] ?? ""}${parts.at(-1)?.[0] ?? ""}`.toUpperCase();
  }
  const source = parts[0] || email || "A";
  return source.slice(0, 2).toUpperCase();
}

function toSwitcherStore(item: SwitcherStore): SwitcherStore {
  return {
    id: item.id,
    slug: item.slug,
    name: item.name,
    canAcceptPayments: item.canAcceptPayments,
  };
}

const getAccount = cache(async (): Promise<DashboardAccount> => {
  const user = await currentUser();
  const email = user?.primaryEmailAddress?.emailAddress ?? "";
  const fullName =
    user?.fullName?.trim() ||
    [user?.firstName, user?.lastName].filter(Boolean).join(" ").trim() ||
    email ||
    "Account";
  return { name: fullName, email, initials: getInitials(fullName, email) };
});

const getStoreChrome = cache(async (slug: string) => {
  const store = await requireOwnerStore(slug);
  const { userId } = await auth();
  const db = await getDb();

  const [stores, counts, requestHeaders] = await Promise.all([
    userId ? listOwnerStores(db, userId) : Promise.resolve([store]),
    getStoreSidebarCounts(db, store.id),
    headers(),
  ]);

  const host = requestHeaders.get("host") ?? "";
  const storeUrl = getStoreUrl(store.slug, host, getRootDomain());

  return {
    currentStore: toSwitcherStore(store),
    stores: stores.map(toSwitcherStore),
    canCreateStore: stores.length < maxStoresPerOwner,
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
              <Skeleton className="h-11 rounded-[10px]" />
              <div className="flex flex-col gap-0.5">
                <Skeleton className="h-8" />
                <Skeleton className="h-8" />
                <Skeleton className="h-8" />
                <Skeleton className="h-8" />
                <Skeleton className="h-8" />
                <Skeleton className="h-8" />
                <Skeleton className="h-8" />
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
              <div className="flex flex-col gap-1">
                <Skeleton className="h-3.5 w-28" />
                <Skeleton className="h-3.5 w-36" />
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
        <Suspense fallback={<Skeleton className="h-8 w-40" />}>
          <MobileStoreHeader params={params} />
        </Suspense>
      }
    >
      {children}
    </DashboardShell>
  );
}
