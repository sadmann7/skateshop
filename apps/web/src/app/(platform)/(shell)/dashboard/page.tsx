import type { Metadata } from "next";

import { auth } from "@clerk/nextjs/server";
import {
  getOwnerStoresActivity,
  listOwnerStores,
  maxStoresPerOwner,
} from "@skateshop/db/dashboard";
import { Button } from "@skateshop/ui/components/button";
import { ExternalLinkIcon } from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";
import { cache, Suspense } from "react";

import { Sparkline } from "@/components/sparkline";
import { getDb } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import {
  StoredPaymentStatus,
  StorePaymentStatus,
} from "./store-payment-status";

export const metadata: Metadata = { title: "Your stores" };

const getStores = cache(async () => {
  const { userId, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn();

  const db = await getDb();
  const [stores, activity, requestHeaders] = await Promise.all([
    listOwnerStores(db, userId),
    getOwnerStoresActivity(db, userId),
    headers(),
  ]);
  const host = requestHeaders.get("host") ?? "";
  return { stores, activity, host };
});

export default function DashboardPage() {
  return (
    <main className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl leading-7.5 font-semibold tracking-tight text-foreground">
            Your stores
          </h1>
          <Suspense>
            <StoreCount />
          </Suspense>
        </div>
        <Suspense>
          <NewStoreAction />
        </Suspense>
      </div>
      <Suspense
        fallback={
          <div
            aria-hidden="true"
            className="grid gap-4 md:grid-cols-2 lg:grid-cols-3"
          >
            <div className="h-36 rounded-xl bg-muted motion-safe:animate-pulse" />
            <div className="h-36 rounded-xl bg-muted motion-safe:animate-pulse" />
          </div>
        }
      >
        <StoreList />
      </Suspense>
    </main>
  );
}

async function StoreCount() {
  const { stores } = await getStores();
  if (stores.length === 0) return null;

  return (
    <p className="text-sm leading-4.5 text-muted-foreground">
      <bdi>
        {stores.length} of {maxStoresPerOwner} stores
      </bdi>
    </p>
  );
}

async function NewStoreAction() {
  const { stores } = await getStores();
  if (stores.length === 0 || stores.length >= maxStoresPerOwner) return null;

  return <Button render={<Link href="/dashboard/new" />}>New store</Button>;
}

async function StoreList() {
  const { stores, activity, host } = await getStores();

  return (
    <>
      {stores.length > 0 ? (
        <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {stores.map((store) => {
            const storeUrl = getStoreUrl(store.slug, host, getRootDomain());
            const storeActivity = activity.get(store.id);
            const toShip = storeActivity?.toShip ?? 0;

            return (
              <li
                key={store.id}
                className="flex flex-col gap-5 rounded-xl border bg-card p-5"
              >
                <div className="flex min-w-0 flex-col gap-1">
                  <Link
                    href={`/dashboard/${store.slug}`}
                    className="self-start rounded-sm text-base leading-6 font-medium text-foreground hover:underline hover:underline-offset-4 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    {store.name}
                  </Link>
                  <a
                    href={storeUrl}
                    dir="ltr"
                    translate="no"
                    className="inline-flex min-w-0 items-center gap-1.5 self-start rounded-sm font-mono text-xs leading-4 break-all text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    {storeUrl.replace(/^https?:\/\//, "")}
                    <ExternalLinkIcon
                      aria-hidden="true"
                      className="size-3.5 shrink-0"
                    />
                  </a>
                </div>
                <div className="flex items-end justify-between gap-4">
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="text-[0.8125rem] leading-4 text-muted-foreground">
                      Net sales, 30 days
                    </span>
                    <span className="font-mono text-xl leading-7 font-medium tracking-[-0.03em] text-foreground tabular-nums">
                      {formatPrice(
                        storeActivity?.sales ?? 0,
                        store.currency,
                        "en",
                      )}
                    </span>
                  </div>
                  <Sparkline
                    values={storeActivity?.daily ?? []}
                    className="h-9 w-28 shrink-0"
                  />
                </div>
                <div className="mt-auto flex items-center justify-between gap-3 border-t pt-4">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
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
                    {toShip > 0 ? (
                      <Link
                        href={`/dashboard/${store.slug}/orders?status=paid`}
                        className="rounded-sm text-xs leading-4 font-medium text-foreground hover:underline hover:underline-offset-4 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                      >
                        <bdi>{toShip} to ship</bdi>
                      </Link>
                    ) : null}
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="shrink-0"
                    render={<Link href={`/dashboard/${store.slug}`} />}
                  >
                    Open store
                  </Button>
                </div>
              </li>
            );
          })}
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
