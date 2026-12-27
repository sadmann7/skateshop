import type { Metadata } from "next";

import { listStoreOrders } from "@skateshop/db/orders";
import { canStoreRole } from "@skateshop/db/store-roles";
import { Button } from "@skateshop/ui/components/button";
import { DataTableSkeleton } from "@skateshop/ui/components/data-table/data-table-skeleton";
import { Main } from "@skateshop/ui/components/main";
import { ReceiptIcon } from "lucide-react";
import { cookies, headers } from "next/headers";
import Link from "next/link";
import { cache, Suspense } from "react";

import { getDb } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { describeDateFilter } from "@/lib/sales-range";
import { toSearchString } from "@/lib/search-params";
import { requireStoreAccess } from "@/lib/store-access";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";
import { parseTimeZone, timeZoneCookie } from "@/lib/time-zone";

import { denseTableClassName } from "../dense-table";
import { PageHeader } from "../page-header";
import { Skeleton } from "../skeleton";
import { CopyStoreLinkButton } from "./copy-store-link-button";
import { OrdersTable } from "./orders-table";
import { getOrdersListOptions, ordersTableConfig } from "./orders-table-config";

export const metadata: Metadata = { title: "Orders" };

type OrdersPageProps = PageProps<"/dashboard/[slug]/orders">;

const getOrders = cache(async (slug: string, search: string) => {
  const store = await requireStoreAccess(slug, "orders");
  const query = ordersTableConfig.parse(new URLSearchParams(search));
  const [db, requestHeaders, cookieStore] = await Promise.all([
    getDb(),
    headers(),
    cookies(),
  ]);
  const timeZone = parseTimeZone(cookieStore.get(timeZoneCookie)?.value);
  const options = getOrdersListOptions(query, timeZone);
  const result = await listStoreOrders(db, store.id, options);
  const host = requestHeaders.get("host") ?? "";
  const storeUrl = getStoreUrl(store, host, getRootDomain());
  const period =
    options.from && options.to
      ? describeDateFilter(options.from, options.to, timeZone)
      : "";
  const isStatusFiltered = Boolean(options.statuses?.length);
  return { store, result, storeUrl, timeZone, period, isStatusFiltered };
});

async function loadOrders({ params, searchParams }: OrdersPageProps) {
  const [{ slug }, search] = await Promise.all([params, searchParams]);
  return getOrders(slug, toSearchString(search));
}

export default function OrdersPage(props: OrdersPageProps) {
  return (
    <Main className="mx-auto flex w-full max-w-5xl flex-col gap-4 pb-16 md:gap-6">
      <PageHeader
        title="Orders"
        description={
          <Suspense
            fallback={
              <span className="flex flex-col sm:block">
                <span className="flex h-4.5 items-center">
                  <Skeleton className="h-3.5 w-64 sm:w-80" />
                </span>
                <span className="flex h-4.5 items-center sm:hidden">
                  <Skeleton className="h-3.5 w-40" />
                </span>
              </span>
            }
          >
            <OrdersSummary {...props} />
          </Suspense>
        }
      />
      <Suspense
        fallback={
          <DataTableSkeleton
            columnCount={7}
            rowCount={20}
            withSearch
            filterCount={2}
            actionCount={1}
            withSelection
            cellWidths={[
              "2.25rem",
              "7.5rem",
              "7.5rem",
              "6.875rem",
              "9.375rem",
              "15rem",
              "6.25rem",
            ]}
            className={denseTableClassName}
          />
        }
      >
        <OrdersList {...props} />
      </Suspense>
    </Main>
  );
}

async function OrdersSummary(props: OrdersPageProps) {
  const { store, result, period } = await loadOrders(props);
  if (result.storeOrderCount === 0) {
    return "Paid orders land here, newest first.";
  }

  const { count, total } = result.sales;
  const uncounted = result.counts.pending + result.counts.canceled;
  const sales =
    count === 0
      ? ["No paid orders", period].filter(Boolean).join(" ")
      : [
          `${count === 1 ? "1 order" : `${count} orders`} ·`,
          formatPrice(total, store.currency, "en"),
          "after refunds",
          period,
        ]
          .filter(Boolean)
          .join(" ");
  return uncounted > 0
    ? `${sales} · ${uncounted} canceled or unpaid not counted`
    : sales;
}

async function OrdersList(props: OrdersPageProps) {
  const { store, result, storeUrl, timeZone, isStatusFiltered } =
    await loadOrders(props);
  const canManagePayments = canStoreRole(store.role, "payments");

  if (result.storeOrderCount === 0) {
    return (
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div
          aria-hidden="true"
          className="hidden h-10 items-center border-b border-border px-5 text-xs text-muted-foreground sm:grid sm:grid-cols-[1fr_1.4fr_1.2fr_1fr_auto]"
        >
          <span>Order</span>
          <span>Customer</span>
          <span>Items</span>
          <span>Status</span>
          <span className="text-end">Total</span>
        </div>
        <div className="flex flex-col items-center gap-4 px-6 py-16 text-center sm:px-8 sm:py-18">
          <span
            aria-hidden="true"
            className="flex size-11 items-center justify-center rounded-xl bg-muted text-muted-foreground"
          >
            <ReceiptIcon className="size-5" />
          </span>
          <div className="flex flex-col gap-1.5">
            <h2 className="text-lg leading-6 font-semibold text-foreground">
              No orders yet
            </h2>
            <p className="max-w-100 text-sm leading-5 text-muted-foreground">
              {store.canAcceptPayments
                ? `Share ${store.name}'s link to get your first order. Every paid order shows up here.`
                : canManagePayments
                  ? `${store.name} can't take orders until payments are on. Once they are, every paid order shows up here.`
                  : `${store.name} can't take orders until its owner sets up payments. Once they do, every paid order shows up here.`}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {store.canAcceptPayments ? (
              <>
                <CopyStoreLinkButton url={storeUrl} variant="default" />
                <Button variant="outline" render={<a href={storeUrl} />}>
                  View store
                </Button>
              </>
            ) : (
              <>
                {canManagePayments ? (
                  <Button
                    render={<Link href={`/dashboard/${store.slug}/payments`} />}
                  >
                    Set up payments
                  </Button>
                ) : null}
                <CopyStoreLinkButton url={storeUrl} />
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <OrdersTable
      slug={store.slug}
      result={result}
      timeZone={timeZone}
      isStatusFiltered={isStatusFiltered}
    />
  );
}
