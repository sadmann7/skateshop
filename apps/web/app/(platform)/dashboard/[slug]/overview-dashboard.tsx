import type { OwnerStore } from "@skateshop/db/dashboard";
import type { StoreOverview } from "@skateshop/db/overview";

import { Button } from "@skateshop/ui/components/button";
import { cn } from "@skateshop/ui/lib/utils";
import { ArrowUpRightIcon } from "lucide-react";
import Link from "next/link";

import { formatPrice } from "@/lib/format";
import { formatOrderNumber } from "@/lib/orders";

import { OrderStatusDot } from "./orders/order-status-pill";
import { PageHeader } from "./page-header";

interface OverviewDashboardProps {
  store: OwnerStore;
  storeUrl: string;
  overview: StoreOverview;
}

const languageNames = new Intl.DisplayNames(["en"], { type: "language" });
const axisDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

function formatAxisDate(isoDate: string) {
  return axisDateFormatter.format(new Date(`${isoDate}T00:00:00Z`));
}

function getSalesDelta(current: number, previous: number) {
  if (previous > 0) {
    const pct = Math.round(((current - previous) / previous) * 100);
    const sign = pct > 0 ? "+" : pct < 0 ? "−" : "";
    return {
      text: `${sign}${Math.abs(pct)}% from the 30 days before`,
      isPositive: pct > 0,
    };
  }
  if (current > 0) {
    return { text: "First sales in 30 days", isPositive: true };
  }
  return { text: "No paid sales yet", isPositive: false };
}

export function OverviewDashboard({
  store,
  storeUrl,
  overview,
}: OverviewDashboardProps) {
  const salesDelta = getSalesDelta(overview.sales30d, overview.salesPrev30d);
  const averageOrder =
    overview.orders30d > 0
      ? Math.round(overview.sales30d / overview.orders30d)
      : 0;
  const itemsPerOrder =
    overview.orders30d > 0
      ? (overview.items30d / overview.orders30d).toFixed(1)
      : null;

  const maxDaily = Math.max(...overview.dailySales.map((day) => day.total), 0);
  const firstDay = overview.dailySales[0];
  const todayBucket = overview.dailySales.at(-1);

  const lowOnlyCount = Math.max(
    0,
    overview.lowStockCount - overview.soldOutCount,
  );
  const activeProductsNote =
    overview.activeProductCount === 0
      ? "No active products"
      : overview.soldOutCount > 0 && lowOnlyCount > 0
        ? `${overview.soldOutCount} sold out · ${lowOnlyCount} low`
        : overview.soldOutCount > 0
          ? `${overview.soldOutCount} sold out`
          : lowOnlyCount > 0
            ? `${lowOnlyCount} low on stock`
            : "All variants stocked";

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
        title: `${label} is sold out`,
        detail: "Restock it or hide the size.",
      });
    } else {
      attentionItems.push({
        key: `stock-${variant.variantId}`,
        href: `/dashboard/${store.slug}/products/${variant.productId}`,
        title: `${label} has ${variant.inventory} left`,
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
      href: `/dashboard/${store.slug}/products/${missing.productId}`,
      title: `${missing.productName} has no ${missingLanguage} copy`,
      detail:
        missing.missingLocale === store.defaultLocale
          ? "Shoppers see another saved language."
          : `${missingLanguage} shoppers see the ${defaultLanguageName} one.`,
    });
  }

  return (
    <main className="flex flex-col gap-6 md:gap-8">
      <PageHeader
        title="Overview"
        description={`Last 30 days · prices in ${store.currency.toUpperCase()}`}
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

      <dl className="grid grid-cols-1 border-y border-border sm:grid-cols-2 lg:grid-cols-4">
        <div className="flex flex-col gap-1.5 py-5 sm:pe-6">
          <dt className="text-[0.8125rem] leading-4 text-muted-foreground">
            Sales
          </dt>
          <dd className="font-mono text-[1.75rem] leading-[2.125rem] font-medium tracking-[-0.03em] text-foreground tabular-nums">
            {formatPrice(overview.sales30d, store.currency, "en")}
          </dd>
          <dd
            className={cn(
              "text-xs leading-4",
              salesDelta.isPositive
                ? "text-emerald-800 dark:text-emerald-300"
                : "text-muted-foreground",
            )}
          >
            {salesDelta.text}
          </dd>
        </div>

        <div className="flex flex-col gap-1.5 border-t border-border py-5 sm:border-s sm:border-t-0 sm:px-6">
          <dt className="text-[0.8125rem] leading-4 text-muted-foreground">
            Orders
          </dt>
          <dd className="font-mono text-[1.75rem] leading-[2.125rem] font-medium tracking-[-0.03em] text-foreground tabular-nums">
            {overview.orders30d}
          </dd>
          <dd className="text-xs leading-4 text-muted-foreground">
            {overview.pendingOrders > 0
              ? `${overview.pendingOrders} waiting on payment`
              : "No pending checkouts"}
          </dd>
        </div>

        <div className="flex flex-col gap-1.5 border-t border-border py-5 sm:pe-6 lg:border-s lg:border-t-0 lg:px-6">
          <dt className="text-[0.8125rem] leading-4 text-muted-foreground">
            Average order
          </dt>
          <dd className="font-mono text-[1.75rem] leading-[2.125rem] font-medium tracking-[-0.03em] text-foreground tabular-nums">
            {formatPrice(averageOrder, store.currency, "en")}
          </dd>
          <dd className="text-xs leading-4 text-muted-foreground">
            {itemsPerOrder
              ? `${itemsPerOrder} items per order`
              : "No paid orders yet"}
          </dd>
        </div>

        <div className="flex flex-col gap-1.5 border-t border-border py-5 sm:border-s sm:px-6 lg:border-t-0 lg:pe-0">
          <dt className="text-[0.8125rem] leading-4 text-muted-foreground">
            Active products
          </dt>
          <dd className="font-mono text-[1.75rem] leading-[2.125rem] font-medium tracking-[-0.03em] text-foreground tabular-nums">
            {overview.activeProductCount}
          </dd>
          <dd className="text-xs leading-4 text-muted-foreground">
            {activeProductsNote}
          </dd>
        </div>
      </dl>

      <section
        aria-label="Daily sales for the last 30 days"
        className="flex flex-col gap-3"
      >
        <ol className="flex h-[120px] items-end gap-1 sm:gap-1.5">
          {overview.dailySales.map((day, index) => {
            const isToday = index === overview.dailySales.length - 1;
            const heightPct =
              maxDaily > 0 && day.total > 0
                ? Math.max(6, Math.round((day.total / maxDaily) * 100))
                : 0;
            const label = `${formatAxisDate(day.date)}: ${formatPrice(day.total, store.currency, "en")}`;

            return (
              <li
                key={day.date}
                title={label}
                className="flex h-full flex-1 items-end"
              >
                <span className="sr-only">{label}</span>
                {heightPct > 0 ? (
                  <span
                    aria-hidden="true"
                    style={{ height: `${heightPct}%` }}
                    className={cn(
                      "block w-full rounded-[3px]",
                      isToday ? "bg-foreground" : "bg-muted-foreground/70",
                    )}
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="block h-px w-full bg-border"
                  />
                )}
              </li>
            );
          })}
        </ol>
        <div className="flex items-center justify-between font-mono text-xs leading-4 text-muted-foreground">
          <span>{firstDay ? formatAxisDate(firstDay.date) : ""}</span>
          <span>
            Today · {formatPrice(todayBucket?.total ?? 0, store.currency, "en")}
          </span>
        </div>
      </section>

      <div className="flex flex-col gap-8 lg:flex-row lg:gap-10">
        <section
          aria-labelledby="recent-orders-heading"
          className="flex min-w-0 flex-1 flex-col"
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
                            "min-w-0 flex-1 truncate text-sm leading-[1.125rem] sm:order-2",
                            isCanceled
                              ? "text-muted-foreground"
                              : "text-foreground",
                          )}
                        >
                          {order.itemSummary || "Order"}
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
          className="flex w-full flex-col lg:w-[300px] lg:shrink-0"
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
                    <span className="text-sm leading-[1.125rem] text-foreground">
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
    </main>
  );
}
