import type { OwnerStore } from "@skateshop/db/dashboard";
import type { StoreOverview } from "@skateshop/db/overview";

import { Button } from "@skateshop/ui/components/button";
import { Main } from "@skateshop/ui/components/main";
import { cn } from "@skateshop/ui/lib/utils";
import { ArrowUpRightIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { Sparkline } from "@/components/sparkline";
import { formatPrice } from "@/lib/format";
import { formatOrderNumber } from "@/lib/orders";
import { getAverageOrderNote, getChange, getSalesDelta } from "@/lib/overview";
import {
  getOrdersHref,
  getPeriodName,
  getSalesRangeDescription,
} from "@/lib/sales-range";

import { OrderStatusDot } from "./orders/order-status-pill";
import { PageHeader } from "./page-header";
import { SalesRangeLegend, SalesRangePicker } from "./sales-range-picker";
import { Skeleton } from "./skeleton";
import {
  StripeBalanceStat,
  StripeBalanceStatFallback,
} from "./stripe-balance-stat";
import { TrendChart } from "./trend-chart";

interface OverviewDashboardProps {
  store: OwnerStore;
  storeUrl: string;
  overview: StoreOverview;
  timeZone: string;
}

const languageNames = new Intl.DisplayNames(["en"], { type: "language" });

const amountClassName =
  "font-mono text-xl leading-7 font-medium tracking-[-0.03em] wrap-anywhere text-foreground tabular-nums sm:text-[1.75rem] sm:leading-8.5";
const positiveClassName = "text-emerald-800 dark:text-emerald-300";

const overviewLayout = {
  main: "group/overview mx-auto flex w-full max-w-5xl flex-col gap-6 md:gap-8",
  rangeBar: "flex flex-wrap items-center justify-between gap-3",
  metricsStack: "flex flex-col gap-6 md:gap-8",
  statsGrid: "grid grid-cols-2 border-y border-border lg:grid-cols-4",
  statCells: [
    "flex flex-col gap-1.5 py-5 pe-4 sm:pe-6",
    "flex flex-col gap-1.5 border-s border-border py-5 ps-4 sm:px-6",
    "flex flex-col gap-1.5 border-t border-border py-5 pe-4 sm:pe-6 lg:border-s lg:border-t-0 lg:px-6",
    "flex flex-col gap-1.5 border-s border-t border-border py-5 ps-4 sm:px-6 lg:border-t-0 lg:pe-0",
  ] as const,
  chartsGrid: "grid gap-8 lg:grid-cols-3 lg:gap-10",
  bottomSplit: "flex flex-col gap-8 lg:flex-row lg:gap-10",
  recentSection: "flex min-w-0 flex-1 flex-col",
  attentionSection: "flex w-full flex-col lg:w-75 lg:shrink-0",
};

function averageOrder(sales: number, orders: number) {
  return orders > 0 ? Math.round(sales / orders) : 0;
}

export function OverviewDashboard({
  store,
  storeUrl,
  overview,
  timeZone,
}: OverviewDashboardProps) {
  const period = getPeriodName(overview.range);
  const salesDelta = getSalesDelta(overview);
  const ordersChange = getChange(overview.orders, overview.previousOrders);
  const currentAverage = averageOrder(overview.sales, overview.orders);
  const averageChange = getChange(
    currentAverage,
    averageOrder(overview.previousSales, overview.previousOrders),
  );
  const averageOrderNote = getAverageOrderNote(overview);

  const defaultLanguageName =
    languageNames.of(store.defaultLocale) ?? store.defaultLocale;

  const attentionItems: {
    key: string;
    href: string;
    title: string;
    detail: string;
  }[] = [];

  for (const variant of overview.lowStockVariants) {
    const label =
      variant.variantName && variant.variantName !== "Default"
        ? `${variant.productName} ${variant.variantName}`
        : variant.productName;
    if (variant.inventory === 0) {
      attentionItems.push({
        key: `stock-${variant.variantId}`,
        href: `/dashboard/${store.slug}/products/${variant.productId}`,
        title: `\u2068${label}\u2069 is sold out`,
        detail: "Restock it or hide the size.",
      });
    } else {
      attentionItems.push({
        key: `stock-${variant.variantId}`,
        href: `/dashboard/${store.slug}/products/${variant.productId}`,
        title: `\u2068${label}\u2069 has ${variant.inventory} left`,
        detail:
          variant.sold30d > 0
            ? `Sold ${variant.sold30d} in the last 30 days.`
            : "Low stock on the storefront.",
      });
    }
  }

  for (const missing of overview.missingTranslations) {
    const missingLanguage =
      languageNames.of(missing.missingLocale) ?? missing.missingLocale;
    attentionItems.push({
      key: `i18n-${missing.productId}-${missing.missingLocale}`,
      href: `/dashboard/${store.slug}/products/${missing.productId}?language=${missing.missingLocale}`,
      title: `\u2068${missing.productName}\u2069 has no ${missingLanguage} copy`,
      detail:
        missing.missingLocale === store.defaultLocale
          ? "Shoppers see another saved language."
          : `${missingLanguage} shoppers see the ${defaultLanguageName} one.`,
    });
  }

  return (
    <Main className={overviewLayout.main}>
      <PageHeader
        title="Overview"
        description={`${getSalesRangeDescription(overview.range, overview.firstDay)} · prices in ${store.currency.toUpperCase()}`}
        actions={
          <>
            <Button size="sm" variant="outline" render={<a href={storeUrl} />}>
              View store
              <ArrowUpRightIcon aria-hidden="true" className="size-3.5" />
            </Button>
            <Button
              size="sm"
              render={<Link href={`/dashboard/${store.slug}/products/new`} />}
            >
              Add product
            </Button>
          </>
        }
      />

      {!store.canAcceptPayments || overview.activeProductCount === 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3">
          <div className="flex items-center gap-2.5 text-sm">
            <span
              aria-hidden="true"
              className="size-2 shrink-0 rounded-full bg-warning"
            />
            <span className="text-foreground">
              {!store.canAcceptPayments
                ? "Stripe onboarding isn't finished, so shoppers can't check out yet."
                : "Your store has no published products yet."}
            </span>
          </div>
          <Button
            size="sm"
            render={
              <Link
                href={
                  !store.canAcceptPayments
                    ? `/dashboard/${store.slug}/payments`
                    : `/dashboard/${store.slug}/products/new`
                }
              />
            }
          >
            {!store.canAcceptPayments ? "Set up payments" : "Add product"}
          </Button>
        </div>
      ) : null}

      <div className={overviewLayout.rangeBar}>
        <SalesRangePicker timeZone={timeZone} />
        <SalesRangeLegend range={overview.range} />
      </div>

      <div
        className={cn(
          overviewLayout.metricsStack,
          "transition-opacity group-has-aria-busy/overview:opacity-60",
        )}
      >
        <dl className={overviewLayout.statsGrid}>
          <div className={overviewLayout.statCells[0]}>
            <dt className="text-[0.8125rem] leading-4 text-muted-foreground">
              Net sales
            </dt>
            <dd className={amountClassName}>
              {formatPrice(overview.sales, store.currency, "en")}
            </dd>
            <dd
              className={cn(
                "text-xs leading-4",
                salesDelta.isPositive
                  ? positiveClassName
                  : "text-muted-foreground",
              )}
            >
              {salesDelta.text}
            </dd>
            <dd className="pt-1">
              <Sparkline values={overview.series.map((point) => point.sales)} />
            </dd>
          </div>

          <div className={overviewLayout.statCells[1]}>
            <dt className="text-[0.8125rem] leading-4 text-muted-foreground">
              Orders
            </dt>
            <dd className={amountClassName}>
              <Link
                href={getOrdersHref(
                  store.slug,
                  overview.firstDay,
                  overview.lastDay,
                )}
                aria-label={`${overview.orders} orders, show them in Orders`}
                className="underline decoration-muted-foreground/40 underline-offset-4 hover:decoration-current"
              >
                {overview.orders}
              </Link>
            </dd>
            <dd
              className={cn(
                "text-xs leading-4",
                ordersChange && ordersChange.pct > 0
                  ? positiveClassName
                  : "text-muted-foreground",
              )}
            >
              {ordersChange
                ? `${ordersChange.text} from the ${period} before`
                : overview.pendingOrders > 0
                  ? `${overview.pendingOrders} waiting on payment`
                  : "No pending checkouts"}
            </dd>
            <dd className="pt-1">
              <Sparkline
                values={overview.series.map((point) => point.orders)}
              />
            </dd>
          </div>

          <div className={overviewLayout.statCells[2]}>
            <dt className="text-[0.8125rem] leading-4 text-muted-foreground">
              Average order
            </dt>
            <dd className={amountClassName}>
              {formatPrice(currentAverage, store.currency, "en")}
            </dd>
            <dd
              className={cn(
                "text-xs leading-4",
                averageChange && averageChange.pct > 0
                  ? positiveClassName
                  : "text-muted-foreground",
              )}
            >
              {averageChange && overview.orders > 0
                ? `${averageChange.text} from the ${period} before`
                : averageOrderNote}
            </dd>
            <dd className="pt-1">
              <Sparkline
                values={overview.series.map((point) =>
                  averageOrder(point.sales, point.orders),
                )}
              />
            </dd>
          </div>

          <div className={overviewLayout.statCells[3]}>
            <dt className="text-[0.8125rem] leading-4 text-muted-foreground">
              Stripe balance
            </dt>
            <Suspense fallback={<StripeBalanceStatFallback />}>
              <StripeBalanceStat store={store} />
            </Suspense>
          </div>
        </dl>

        <div className={overviewLayout.chartsGrid}>
          <section
            aria-labelledby="sales-chart-heading"
            className="flex min-w-0 flex-col gap-3 lg:col-span-2"
          >
            <h2
              id="sales-chart-heading"
              className="text-base leading-5 font-medium text-foreground"
            >
              Net sales
            </h2>
            <TrendChart
              label={`Net sales per ${overview.unit}, last ${period} and the ${period} before`}
              format="money"
              currency={store.currency}
              data={overview.series.map((point) => ({
                key: point.key,
                previousKey: point.previousKey,
                value: point.sales,
                previousValue: point.previousSales,
              }))}
            />
          </section>
          <section
            aria-labelledby="orders-chart-heading"
            className="flex min-w-0 flex-col gap-3"
          >
            <h2
              id="orders-chart-heading"
              className="text-base leading-5 font-medium text-foreground"
            >
              Orders
            </h2>
            <TrendChart
              label={`Paid orders per ${overview.unit}, last ${period} and the ${period} before`}
              format="count"
              variant="bar"
              currency={store.currency}
              data={overview.series.map((point) => ({
                key: point.key,
                previousKey: point.previousKey,
                value: point.orders,
                previousValue: point.previousOrders,
              }))}
            />
          </section>
        </div>
      </div>

      <div className={overviewLayout.bottomSplit}>
        <section
          aria-labelledby="recent-orders-heading"
          className={overviewLayout.recentSection}
        >
          <div className="flex items-center justify-between pb-3">
            <h2
              id="recent-orders-heading"
              className="text-base leading-5 font-medium text-foreground"
            >
              Recent orders
            </h2>
            <Link
              href={`/dashboard/${store.slug}/orders`}
              className="text-[0.8125rem] leading-4 text-muted-foreground transition-colors hover:text-foreground"
            >
              View all
            </Link>
          </div>

          {overview.recentOrders.length === 0 ? (
            <p className="border-y border-border py-6 text-sm text-muted-foreground">
              No orders yet.
            </p>
          ) : (
            <ul className="flex flex-col border-b border-border">
              {overview.recentOrders.map((order) => {
                const isCanceled = order.status === "canceled";

                return (
                  <li key={order.id} className="border-t border-border">
                    <Link
                      href={`/dashboard/${store.slug}/orders/${order.id}`}
                      className="flex min-h-11 flex-col gap-1 py-2.5 transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none sm:flex-row sm:items-center sm:gap-3 sm:py-2"
                    >
                      <div className="flex items-center justify-between gap-2 sm:contents">
                        <span
                          className={cn(
                            "shrink-0 font-mono text-[0.8125rem] leading-4 sm:w-20",
                            isCanceled
                              ? "text-muted-foreground"
                              : "text-foreground",
                          )}
                        >
                          {formatOrderNumber(order.id)}
                        </span>
                        <span
                          className={cn(
                            "min-w-20 shrink-0 text-end font-mono text-[0.8125rem] leading-4 whitespace-nowrap tabular-nums sm:order-4",
                            isCanceled
                              ? "text-muted-foreground line-through"
                              : "text-foreground",
                          )}
                        >
                          {formatPrice(order.total, order.currency, "en")}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-3 sm:contents">
                        <span
                          className={cn(
                            "min-w-0 flex-1 truncate text-sm leading-4.5 sm:order-2",
                            isCanceled
                              ? "text-muted-foreground"
                              : "text-foreground",
                          )}
                        >
                          <bdi>{order.itemSummary || "Order"}</bdi>
                        </span>
                        <span className="shrink-0 sm:order-3 sm:w-24">
                          <OrderStatusDot status={order.status} />
                        </span>
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section
          aria-labelledby="needs-attention-heading"
          className={overviewLayout.attentionSection}
        >
          <h2
            id="needs-attention-heading"
            className="pb-3 text-base leading-5 font-medium text-foreground"
          >
            Needs attention
          </h2>
          {attentionItems.length === 0 ? (
            <p className="border-y border-border py-6 text-sm text-muted-foreground">
              Nothing needs attention right now.
            </p>
          ) : (
            <ul className="flex flex-col border-b border-border">
              {attentionItems.map((item) => (
                <li key={item.key} className="border-t border-border">
                  <Link
                    href={item.href}
                    className="flex flex-col gap-1 py-3 transition-colors hover:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    <span className="text-sm leading-4.5 text-foreground">
                      {item.title}
                    </span>
                    <span className="text-[0.8125rem] leading-4 text-muted-foreground">
                      {item.detail}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Main>
  );
}

export function OverviewDashboardSkeleton() {
  return (
    <Main aria-busy="true" className={overviewLayout.main}>
      <PageHeader
        title="Overview"
        description={
          <span className="flex h-4.5 items-center">
            <Skeleton className="h-3.5 w-52" />
          </span>
        }
        actions={
          <>
            <Skeleton className="h-8 w-25 rounded-md" />
            <Skeleton className="h-8 w-26 rounded-md" />
          </>
        }
      />

      <div className={overviewLayout.rangeBar}>
        <Skeleton className="h-8 w-44 rounded-lg" />
        <Skeleton className="h-4 w-48" />
      </div>

      <div aria-hidden="true" className={overviewLayout.metricsStack}>
        <dl className={overviewLayout.statsGrid}>
          {overviewLayout.statCells.map((cellClassName, index) => (
            <div key={index} className={cellClassName}>
              <dt className="flex h-4 items-center">
                <Skeleton className="h-3 w-20" />
              </dt>
              <dd className="flex h-7 items-center sm:h-8.5">
                <Skeleton className="h-5.5 w-24 sm:h-7" />
              </dd>
              <dd className="flex flex-col">
                <span className="flex h-4 items-center">
                  <Skeleton className="h-3 w-32" />
                </span>
                {index < 3 ? (
                  <span className="flex h-4 items-center sm:hidden">
                    <Skeleton className="h-3 w-16" />
                  </span>
                ) : null}
              </dd>
              {index < 3 ? (
                <dd className="pt-1">
                  <Skeleton className="h-8 w-full rounded-sm" />
                </dd>
              ) : null}
            </div>
          ))}
        </dl>

        <div className={overviewLayout.chartsGrid}>
          <div className="flex min-w-0 flex-col gap-3 lg:col-span-2">
            <div className="flex h-5 items-center">
              <Skeleton className="h-4 w-20" />
            </div>
            <Skeleton className="h-48 w-full rounded-lg sm:h-56" />
          </div>
          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex h-5 items-center">
              <Skeleton className="h-4 w-16" />
            </div>
            <Skeleton className="h-48 w-full rounded-lg sm:h-56" />
          </div>
        </div>
      </div>

      <div aria-hidden="true" className={overviewLayout.bottomSplit}>
        <div className={overviewLayout.recentSection}>
          <div className="flex items-center justify-between pb-3">
            <div className="flex h-5 items-center">
              <Skeleton className="h-4 w-28" />
            </div>
            <Skeleton className="h-3.5 w-12" />
          </div>
          <ul className="flex flex-col border-b border-border">
            {Array.from({ length: 5 }).map((_, index) => (
              <li
                key={index}
                className="flex min-h-11 flex-col gap-1 border-t border-border py-2.5 sm:flex-row sm:items-center sm:gap-3 sm:py-2"
              >
                <div className="flex items-center justify-between gap-2 sm:contents">
                  <Skeleton className="h-4 w-20 shrink-0" />
                  <Skeleton className="h-4 w-20 shrink-0 sm:order-4" />
                </div>
                <div className="flex items-center justify-between gap-3 sm:contents">
                  <Skeleton className="h-4.5 min-w-0 flex-1 sm:order-2" />
                  <Skeleton className="h-4 w-20 shrink-0 sm:order-3 sm:w-24" />
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className={overviewLayout.attentionSection}>
          <div className="pb-3">
            <div className="flex h-5 items-center">
              <Skeleton className="h-4 w-32" />
            </div>
          </div>
          <ul className="flex flex-col border-b border-border">
            {Array.from({ length: 6 }).map((_, index) => (
              <li
                key={index}
                className="flex flex-col gap-1 border-t border-border py-3"
              >
                <Skeleton className="h-4.5 w-48" />
                {index < 2 ? <Skeleton className="h-4 w-32 sm:hidden" /> : null}
                <Skeleton className="h-4 w-36" />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </Main>
  );
}
