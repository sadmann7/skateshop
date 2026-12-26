import type { Metadata } from "next";

import { auth } from "@clerk/nextjs/server";
import {
  getMemberStoresActivity,
  listMemberStores,
  maxStoresPerOwner,
} from "@skateshop/db/dashboard";
import {
  canStoreRole,
  type StoreRole,
  storeRoleLabels,
} from "@skateshop/db/store-roles";
import { Button } from "@skateshop/ui/components/button";
import { Main } from "@skateshop/ui/components/main";
import { cn } from "@skateshop/ui/lib/utils";
import { ExternalLinkIcon } from "lucide-react";
import { headers } from "next/headers";
import Image from "next/image";
import Link from "next/link";
import { cache, Suspense } from "react";

import { Sparkline } from "@/components/sparkline";
import { getDb } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import {
  getStoreBrandInitial,
  resolveAccentContrast,
} from "@/lib/store-branding";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import {
  StoredPaymentStatus,
  StorePaymentStatus,
} from "./store-payment-status";

export const metadata: Metadata = { title: "Your stores" };

const storeCardClassName =
  "relative flex min-w-0 flex-col gap-4 rounded-xl border bg-card p-4";

const getStores = cache(async () => {
  const { userId, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn();

  const db = await getDb();
  const [stores, activity, requestHeaders] = await Promise.all([
    listMemberStores(db, userId),
    getMemberStoresActivity(db, userId),
    headers(),
  ]);
  const host = requestHeaders.get("host") ?? "";
  const ownedCount = stores.filter((store) => store.role === "owner").length;
  return { stores, activity, host, ownedCount };
});

export default function DashboardPage() {
  return (
    <Main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl leading-7.5 font-semibold tracking-tight text-foreground">
            Your stores
          </h1>
          <Suspense
            fallback={
              <div aria-hidden="true" className="flex h-4.5 items-center">
                <span className="h-3.5 w-24 rounded-md bg-muted motion-safe:animate-pulse" />
              </div>
            }
          >
            <StoreCount />
          </Suspense>
        </div>
        <Suspense
          fallback={
            <div
              aria-hidden="true"
              className="h-9 w-25 rounded-lg bg-muted motion-safe:animate-pulse"
            />
          }
        >
          <NewStoreAction />
        </Suspense>
      </div>
      <Suspense
        fallback={
          <ul
            aria-hidden="true"
            className="grid gap-4 md:grid-cols-2 lg:grid-cols-3"
          >
            <StoreCardSkeleton />
            <StoreCardSkeleton />
          </ul>
        }
      >
        <StoreList />
      </Suspense>
    </Main>
  );
}

async function StoreCount() {
  const { stores, ownedCount } = await getStores();
  if (stores.length === 0) return null;

  const joinedCount = stores.length - ownedCount;
  return (
    <p className="text-sm leading-4.5 text-muted-foreground">
      <bdi>
        You own {ownedCount} of {maxStoresPerOwner} stores
        {joinedCount > 0
          ? ` · on the team of ${joinedCount === 1 ? "1 other" : `${joinedCount} others`}`
          : ""}
      </bdi>
    </p>
  );
}

async function NewStoreAction() {
  const { stores, ownedCount } = await getStores();
  if (stores.length === 0 || ownedCount >= maxStoresPerOwner) return null;

  return <Button render={<Link href="/dashboard/new" />}>New store</Button>;
}

async function StoreList() {
  const { stores, activity, host } = await getStores();

  return (
    <>
      {stores.length > 0 ? (
        <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {stores.map((store) => (
            <StoreCard
              key={store.id}
              store={store}
              storeUrl={getStoreUrl(store, host, getRootDomain())}
              activity={activity.get(store.id)}
            />
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-start gap-4 rounded-xl border border-dashed p-8">
          <div className="flex flex-col gap-1">
            <h2 className="text-base leading-6 font-medium">
              You don't own a store yet
            </h2>
            <p className="text-sm leading-5 text-muted-foreground">
              Pick a name, a subdomain and the languages it sells in. Stripe and
              products come next.
            </p>
          </div>
          <Button render={<Link href="/dashboard/new" />}>
            Create your first store
          </Button>
        </div>
      )}
    </>
  );
}

type OwnerStore = Awaited<ReturnType<typeof listMemberStores>>[number];
type StoreActivity = ReturnType<
  Awaited<ReturnType<typeof getMemberStoresActivity>>["get"]
>;

interface StoreCardProps {
  store: OwnerStore;
  storeUrl: string;
  activity: StoreActivity;
}

function StoreCard({ store, storeUrl, activity }: StoreCardProps) {
  const canSeeSales = canStoreRole(store.role, "analytics");
  const sales = activity?.sales ?? 0;
  const toShip = activity?.toShip ?? 0;
  const liveProducts = activity?.liveProducts ?? 0;
  const hasSales = activity?.daily.some((value) => value !== 0) ?? false;

  return (
    <li
      className={cn(
        storeCardClassName,
        "transition-colors has-[[data-slot=store-card-link]:focus-visible]:border-ring has-[[data-slot=store-card-link]:focus-visible]:ring-3 has-[[data-slot=store-card-link]:focus-visible]:ring-ring/50 has-[[data-slot=store-card-link]:hover]:bg-muted",
      )}
    >
      <div className="flex items-start gap-3">
        <StoreTile store={store} />
        <div className="flex min-w-0 flex-1 flex-col">
          <Link
            href={`/dashboard/${store.slug}`}
            data-slot="store-card-link"
            className="max-w-full self-start truncate text-base leading-6 font-medium text-foreground after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none"
          >
            {store.name}
          </Link>
          <a
            href={storeUrl}
            dir="ltr"
            translate="no"
            title={storeUrl}
            className="relative z-10 -mx-1 inline-flex min-h-6 max-w-[calc(100%+0.5rem)] min-w-0 items-center gap-1.5 self-start rounded-sm px-1 font-mono text-xs leading-4 text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <span className="truncate">
              {storeUrl.replace(/^https?:\/\//, "")}
            </span>
            <ExternalLinkIcon
              aria-hidden="true"
              className="size-3.5 shrink-0"
            />
          </a>
        </div>
        <StoreRoleBadge role={store.role} />
      </div>
      <div className="flex items-center gap-4">
        <div className="flex flex-col gap-1">
          <span className="font-mono text-xl leading-7 font-medium tracking-[-0.03em] text-foreground tabular-nums">
            {canSeeSales
              ? formatPrice(sales, store.currency, "en")
              : liveProducts}
          </span>
          <span className="text-[0.8125rem] leading-4 text-muted-foreground">
            {canSeeSales
              ? hasSales
                ? "Net sales, 30 days"
                : "No sales in the last 30 days"
              : liveProducts === 1
                ? "Product live"
                : "Products live"}
          </span>
        </div>
        {canSeeSales && hasSales ? (
          <div className="min-w-0 flex-1">
            <Sparkline values={activity?.daily ?? []} className="h-10" />
          </div>
        ) : null}
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t pt-3">
        {canStoreRole(store.role, "payments") ? (
          <Link
            href={`/dashboard/${store.slug}/payments`}
            className="relative z-10 flex rounded-full transition-opacity hover:opacity-80 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            <span className="sr-only">{store.name} payments: </span>
            <Suspense
              fallback={
                <StoredPaymentStatus
                  canAcceptPayments={store.canAcceptPayments}
                />
              }
            >
              <StorePaymentStatus
                stripeAccountId={store.stripeAccountId}
                currency={store.currency}
                canAcceptPayments={store.canAcceptPayments}
              />
            </Suspense>
          </Link>
        ) : (
          <StoredPaymentStatus canAcceptPayments={store.canAcceptPayments} />
        )}
        <div className="flex flex-wrap items-center gap-x-1.5 text-xs leading-4 text-muted-foreground">
          {canSeeSales ? (
            <>
              <bdi>
                {liveProducts} live{" "}
                {liveProducts === 1 ? "product" : "products"}
              </bdi>
              <span aria-hidden="true">·</span>
            </>
          ) : null}
          {toShip > 0 ? (
            <Link
              href={`/dashboard/${store.slug}/orders?status=paid`}
              className="relative z-10 rounded-sm font-medium text-foreground underline-offset-4 hover:underline focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <bdi>{toShip} to ship</bdi>
            </Link>
          ) : (
            <span>Nothing to ship</span>
          )}
        </div>
      </div>
    </li>
  );
}

function StoreRoleBadge({ role }: { role: StoreRole }) {
  return (
    <span className="mt-0.5 inline-flex h-5.5 shrink-0 items-center rounded-full border px-2 text-xs leading-4 font-medium text-muted-foreground">
      <span className="sr-only">Your role: </span>
      {storeRoleLabels[role]}
    </span>
  );
}

function StoreCardSkeleton() {
  return (
    <li className={storeCardClassName}>
      <div className="flex items-start gap-3">
        <div className="size-10 shrink-0 rounded-lg bg-muted motion-safe:animate-pulse" />
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex h-6 items-center">
            <div className="h-4 w-32 rounded-sm bg-muted motion-safe:animate-pulse" />
          </div>
          <div className="flex h-6 items-center">
            <div className="h-3 w-40 rounded-sm bg-muted motion-safe:animate-pulse" />
          </div>
        </div>
        <div className="mt-0.5 h-5.5 w-14 shrink-0 rounded-full bg-muted motion-safe:animate-pulse" />
      </div>
      <div className="flex items-center gap-4">
        <div className="flex flex-col gap-1">
          <div className="flex h-7 items-center">
            <div className="h-5 w-28 rounded-sm bg-muted motion-safe:animate-pulse" />
          </div>
          <div className="flex h-4 items-center">
            <div className="h-3 w-24 rounded-sm bg-muted motion-safe:animate-pulse" />
          </div>
        </div>
        <div className="h-10 flex-1 rounded-sm bg-muted motion-safe:animate-pulse" />
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-t pt-3">
        <div className="h-5.5 w-32.5 rounded-full bg-muted motion-safe:animate-pulse" />
        <div className="h-4 w-40 rounded-sm bg-muted motion-safe:animate-pulse" />
      </div>
    </li>
  );
}

function StoreTile({ store }: { store: OwnerStore }) {
  if (store.logo) {
    return (
      <span className="relative size-10 shrink-0 overflow-hidden rounded-lg">
        <Image
          src={store.logo}
          alt=""
          width={40}
          height={40}
          className="size-full object-cover"
        />
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-foreground/10 ring-inset"
        />
      </span>
    );
  }

  const contrast = store.accentColor
    ? resolveAccentContrast(store.accentColor)
    : null;

  return (
    <span
      aria-hidden="true"
      className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary text-base font-semibold text-primary-foreground ring-1 ring-foreground/10 ring-inset"
      style={
        contrast?.isAccessible
          ? { backgroundColor: contrast.hex, color: contrast.foreground }
          : undefined
      }
    >
      {getStoreBrandInitial(store)}
    </span>
  );
}
