import type { Metadata } from "next";

import { listStoreOrders } from "@skateshop/db/orders";
import { Button } from "@skateshop/ui/components/button";
import { cn } from "@skateshop/ui/lib/utils";
import { ReceiptIcon } from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";
import { cache, Suspense } from "react";

import { getDb } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import {
  formatOrderNumber,
  type OrderStatusFilter,
  parseOrderStatusFilter,
} from "@/lib/orders";
import { requireOwnerStore } from "@/lib/owner-store";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import { PageHeader } from "../page-header";
import { Skeleton } from "../skeleton";
import { CopyStoreLinkButton } from "./copy-store-link-button";
import { OrderDate } from "./order-date";
import { OrderStatusPill } from "./order-status-pill";
import { OrdersToolbar } from "./orders-toolbar";

export const metadata: Metadata = { title: "Orders" };

function buildPageHref(
  slug: string,
  status: OrderStatusFilter,
  query: string,
  page: number,
) {
  const params = new URLSearchParams();
  if (status !== "all") params.set("status", status);
  if (query) params.set("q", query);
  if (page > 1) params.set("page", String(page));
  const search = params.toString();
  return `/dashboard/${slug}/orders${search ? `?${search}` : ""}`;
}

type OrdersPageProps = PageProps<"/dashboard/[slug]/orders">;

const getOrders = cache(
  async (
    slug: string,
    status: OrderStatusFilter,
    query: string,
    page: number,
  ) => {
    const store = await requireOwnerStore(slug);
    const db = await getDb();
    const [result, requestHeaders] = await Promise.all([
      listStoreOrders(db, store.id, {
        status: status === "all" ? undefined : status,
        query,
        page,
        pageSize: 20,
      }),
      headers(),
    ]);
    const host = requestHeaders.get("host") ?? "";
    const storeUrl = getStoreUrl(store.slug, host, getRootDomain());
    return { store, result, storeUrl };
  },
);

async function loadOrders({ params, searchParams }: OrdersPageProps) {
  const { slug } = await params;
  const resolvedSearch = await searchParams;

  const statusFilter = parseOrderStatusFilter(resolvedSearch.status);
  const rawQuery = Array.isArray(resolvedSearch.q)
    ? (resolvedSearch.q[0] ?? "")
    : (resolvedSearch.q ?? "");
  const query = rawQuery.trim();
  const rawPage = Array.isArray(resolvedSearch.page)
    ? resolvedSearch.page[0]
    : resolvedSearch.page;
  const parsedPage = Number.parseInt(rawPage ?? "1", 10);
  const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;

  const orders = await getOrders(slug, statusFilter, query, page);
  return { ...orders, statusFilter, query };
}

export default function OrdersPage(props: OrdersPageProps) {
  return (
    <main className="flex flex-col gap-4 md:gap-6">
      <PageHeader
        title="Orders"
        description={
          <Suspense fallback={<Skeleton className="inline-block h-3.5 w-56" />}>
            <OrdersSummary {...props} />
          </Suspense>
        }
      />
      <Suspense fallback={<Skeleton className="h-96 rounded-xl" />}>
        <OrdersList {...props} />
      </Suspense>
    </main>
  );
}

async function OrdersSummary(props: OrdersPageProps) {
  const { store, result } = await loadOrders(props);
  if (result.counts.all === 0) return "Paid orders land here, newest first.";

  return (
    <span className="hidden sm:inline">
      {result.counts.all === 1 ? "1 order" : `${result.counts.all} orders`} ·{" "}
      {formatPrice(result.last30Days.total, store.currency, "en")} in the last
      30 days
    </span>
  );
}

async function OrdersList(props: OrdersPageProps) {
  const { store, result, storeUrl, statusFilter, query } =
    await loadOrders(props);

  if (result.counts.all === 0) {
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
            <p className="max-w-[400px] text-sm leading-5 text-muted-foreground">
              {store.canAcceptPayments
                ? `Share ${store.name}'s link to get your first order. Every paid order shows up here.`
                : `${store.name} can't take orders until payments are on. Once they are, every paid order shows up here.`}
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
                <Button
                  render={<Link href={`/dashboard/${store.slug}/payments`} />}
                >
                  Set up payments
                </Button>
                <CopyStoreLinkButton url={storeUrl} />
              </>
            )}
          </div>
        </div>
      </div>
    );
  }

  const now = new Date();
  const start =
    result.filteredTotal === 0 ? 0 : (result.page - 1) * result.pageSize + 1;
  const end = Math.min(result.page * result.pageSize, result.filteredTotal);
  const hasPrevious = result.page > 1;
  const hasNext = end < result.filteredTotal;

  return (
    <>
      <OrdersToolbar
        slug={store.slug}
        status={statusFilter}
        query={query}
        counts={result.counts}
      />

      {result.orders.length === 0 ? (
        <div className="flex flex-col items-start gap-3 border-t border-border py-10">
          <p className="text-sm text-muted-foreground">
            No orders match this filter.
          </p>
          <Button
            size="sm"
            variant="outline"
            render={<Link href={`/dashboard/${store.slug}/orders`} />}
          >
            Clear filters
          </Button>
        </div>
      ) : (
        <>
          <div className="hidden md:block">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="h-9 border-b border-border text-start text-[0.8125rem] leading-4 text-muted-foreground">
                  <th scope="col" className="w-28 pe-3 text-start font-normal">
                    Order
                  </th>
                  <th scope="col" className="w-36 pe-3 text-start font-normal">
                    Date
                  </th>
                  <th scope="col" className="pe-3 text-start font-normal">
                    Customer
                  </th>
                  <th scope="col" className="w-28 pe-3 text-start font-normal">
                    Items
                  </th>
                  <th scope="col" className="w-28 pe-3 text-start font-normal">
                    Status
                  </th>
                  <th scope="col" className="w-28 text-end font-normal">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {result.orders.map((order) => {
                  const isCanceled = order.status === "canceled";
                  const customerLabel = order.email ?? "No email";

                  return (
                    <tr
                      key={order.id}
                      className="relative h-12 border-b border-border transition-colors hover:bg-muted/60"
                    >
                      <td className="pe-3 font-mono text-[0.8125rem] leading-4 font-medium whitespace-nowrap">
                        <Link
                          href={`/dashboard/${store.slug}/orders/${order.id}`}
                          className={cn(
                            "after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset",
                            isCanceled
                              ? "text-muted-foreground"
                              : "text-foreground",
                          )}
                        >
                          {formatOrderNumber(order.id)}
                        </Link>
                      </td>
                      <td className="pe-3 whitespace-nowrap text-muted-foreground">
                        <OrderDate
                          date={order.paidAt ?? order.createdAt}
                          now={now}
                        />
                      </td>
                      <td
                        className={cn(
                          "max-w-0 truncate pe-3",
                          isCanceled || !order.email
                            ? "text-muted-foreground"
                            : "text-foreground",
                        )}
                      >
                        {customerLabel}
                      </td>
                      <td
                        className={cn(
                          "pe-3 whitespace-nowrap",
                          isCanceled
                            ? "text-muted-foreground"
                            : "text-foreground",
                        )}
                      >
                        {order.itemCount === 1
                          ? "1 item"
                          : `${order.itemCount} items`}
                      </td>
                      <td className="pe-3">
                        <OrderStatusPill status={order.status} />
                      </td>
                      <td
                        className={cn(
                          "text-end font-mono text-[0.8125rem] leading-4 whitespace-nowrap tabular-nums",
                          isCanceled
                            ? "text-muted-foreground"
                            : "text-foreground",
                        )}
                      >
                        {formatPrice(order.total, order.currency, "en")}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <ul className="flex flex-col md:hidden">
            {result.orders.map((order) => {
              const isCanceled = order.status === "canceled";
              const metaLeft = order.email ?? "No email";

              return (
                <li
                  key={order.id}
                  className="relative border-b border-border py-3"
                >
                  <Link
                    href={`/dashboard/${store.slug}/orders/${order.id}`}
                    className="flex flex-col gap-1 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    <div className="flex items-baseline justify-between gap-2">
                      <span
                        className={cn(
                          "font-mono text-sm leading-[1.125rem] font-medium",
                          isCanceled
                            ? "text-muted-foreground"
                            : "text-foreground",
                        )}
                      >
                        {formatOrderNumber(order.id)}
                      </span>
                      <span
                        className={cn(
                          "font-mono text-sm leading-[1.125rem] tabular-nums",
                          isCanceled
                            ? "text-muted-foreground"
                            : "text-foreground",
                        )}
                      >
                        {formatPrice(order.total, order.currency, "en")}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="min-w-0 truncate text-[0.8125rem] leading-4 text-muted-foreground">
                        {metaLeft} ·{" "}
                        <OrderDate
                          date={order.paidAt ?? order.createdAt}
                          now={now}
                        />
                      </span>
                      <OrderStatusPill status={order.status} />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="flex items-center justify-between gap-4 pt-2">
            <p className="text-[0.8125rem] leading-4 text-muted-foreground">
              Showing {start}–{end} of {result.filteredTotal}
            </p>
            <div className="flex items-center gap-2">
              {hasPrevious ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 px-2.5 text-[0.8125rem]"
                  render={
                    <Link
                      href={buildPageHref(
                        store.slug,
                        statusFilter,
                        query,
                        result.page - 1,
                      )}
                    />
                  }
                >
                  Previous
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  disabled
                  className="h-7 px-2.5 text-[0.8125rem]"
                >
                  Previous
                </Button>
              )}
              {hasNext ? (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 px-2.5 text-[0.8125rem]"
                  render={
                    <Link
                      href={buildPageHref(
                        store.slug,
                        statusFilter,
                        query,
                        result.page + 1,
                      )}
                    />
                  }
                >
                  Next
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  disabled
                  className="h-7 px-2.5 text-[0.8125rem]"
                >
                  Next
                </Button>
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}
