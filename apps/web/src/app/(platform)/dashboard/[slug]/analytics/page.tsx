import type { Metadata } from "next";

import { getStoreAnalytics } from "@skateshop/db/analytics";
import { Main } from "@skateshop/ui/components/main";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@skateshop/ui/components/table";
import { cn } from "@skateshop/ui/lib/utils";
import { cookies } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { formatPrice, isolate } from "@/lib/format";
import { getChange } from "@/lib/overview";
import {
  getCurrentPeriod,
  getOrdersHref,
  getPeriodName,
  getSalesRangeDescription,
  salesRangeParser,
} from "@/lib/sales-range";
import { requireStoreAccess } from "@/lib/store-access";
import { parseTimeZone, timeZoneCookie } from "@/lib/time-zone";

import { PageHeader } from "../page-header";
import { SalesRangeLegend, SalesRangePicker } from "../sales-range-picker";
import { Skeleton } from "../skeleton";
import { TrendChart } from "../trend-chart";
import { BestSellers } from "./best-sellers";
import { RankedList } from "./ranked-list";

export const metadata: Metadata = { title: "Analytics" };

type AnalyticsPageProps = PageProps<"/dashboard/[slug]/analytics">;

const amountClassName =
  "font-mono text-xl leading-7 font-medium tracking-[-0.03em] wrap-anywhere text-foreground tabular-nums sm:text-[1.75rem] sm:leading-8.5";
const headingClassName = "text-base leading-5 font-medium text-foreground";
const languageNames = new Intl.DisplayNames(["en"], { type: "language" });
const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
const percentFormatter = new Intl.NumberFormat("en-US", {
  style: "percent",
  maximumFractionDigits: 1,
});

function ordersLabel(orders: number) {
  return orders === 1 ? "1 order" : `${orders} orders`;
}

function getRegionName(code: string | null) {
  if (!code) return "No shipping address";
  try {
    return regionNames.of(code) ?? code;
  } catch {
    return code;
  }
}

function RankedListSkeleton({ rows }: { rows: number }) {
  return (
    <ol aria-hidden="true" className="flex flex-col border-b border-border">
      {Array.from({ length: rows }).map((_, index) => (
        <li
          key={index}
          className="flex flex-col gap-2 border-t border-border py-2.5"
        >
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-4.5 w-36" />
            <Skeleton className="h-4 w-24 shrink-0" />
          </div>
          <Skeleton className="h-1 w-full rounded-full" />
        </li>
      ))}
    </ol>
  );
}

export default function AnalyticsPage(props: AnalyticsPageProps) {
  return (
    <Suspense
      fallback={
        <Main
          aria-busy="true"
          className="group/overview mx-auto flex w-full max-w-5xl flex-col gap-6 md:gap-8"
        >
          <PageHeader
            title="Analytics"
            description={
              <span className="flex h-4.5 items-center">
                <Skeleton className="h-3.5 w-52" />
              </span>
            }
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Skeleton className="h-8 w-44 rounded-lg" />
            <Skeleton className="h-4 w-48" />
          </div>
          <div aria-hidden="true" className="flex flex-col gap-8 md:gap-10">
            <dl className="grid grid-cols-2 border-y border-border lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, index) => (
                <div
                  key={index}
                  className={cn(
                    "flex flex-col gap-1.5 py-5",
                    index % 2 === 0 ? "pe-4 sm:pe-6" : "border-s ps-4 sm:px-6",
                    index >= 2 && "border-t lg:border-t-0",
                    index === 2 && "lg:border-s lg:px-6",
                    index === 3 && "lg:pe-0",
                  )}
                >
                  <dt className="flex h-4 items-center">
                    <Skeleton className="h-3 w-18" />
                  </dt>
                  <dd className="flex h-7 items-center sm:h-8.5">
                    <Skeleton className="h-5.5 w-24 sm:h-7" />
                  </dd>
                  <dd className="flex flex-col">
                    <span className="flex h-4 items-center">
                      <Skeleton className="h-3 w-28" />
                    </span>
                    {index === 0 || index === 2 ? (
                      <span className="flex h-4 items-center sm:hidden">
                        <Skeleton className="h-3 w-14" />
                      </span>
                    ) : null}
                  </dd>
                  <dd className="flex h-4 items-center">
                    <Skeleton className="h-3 w-24" />
                  </dd>
                </div>
              ))}
            </dl>

            <div className="flex flex-col gap-3">
              <div className="flex h-5 items-center">
                <Skeleton className="h-4 w-24" />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Skeleton className="h-8 w-36 rounded-lg" />
                <Skeleton className="h-8 w-32 rounded-lg" />
              </div>
              <RankedListSkeleton rows={10} />
              <div className="flex h-4 items-center">
                <Skeleton className="h-3 w-72" />
              </div>
            </div>

            <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3 lg:gap-10">
              {[1, 2, 4].map((rows, index) => (
                <div key={index} className="flex min-w-0 flex-col gap-3">
                  <div className="flex h-5 items-center">
                    <Skeleton className="h-4 w-28" />
                  </div>
                  <RankedListSkeleton rows={rows} />
                </div>
              ))}
            </div>

            <div className="-mt-4 flex h-4 items-center md:-mt-6">
              <Skeleton className="h-3 w-96 max-w-full" />
            </div>

            <div className="grid gap-8 lg:grid-cols-2 lg:gap-10">
              {Array.from({ length: 2 }).map((_, index) => (
                <div key={index} className="flex min-w-0 flex-col gap-3">
                  <div className="flex h-5 items-center">
                    <Skeleton className="h-4 w-24" />
                  </div>
                  <Skeleton className="h-48 w-full rounded-lg sm:h-56" />
                </div>
              ))}
            </div>

            <div className="grid gap-8 lg:grid-cols-3 lg:gap-10">
              <div className="flex min-w-0 flex-col gap-3 lg:col-span-2">
                <div className="flex h-5 items-center">
                  <Skeleton className="h-4 w-28" />
                </div>
                <Skeleton className="h-39 w-full rounded-lg" />
              </div>
              <div className="flex min-w-0 flex-col gap-3">
                <div className="flex h-5 items-center">
                  <Skeleton className="h-4 w-44" />
                </div>
                <div className="flex flex-col gap-4 border-t border-border pt-4">
                  <Skeleton className="h-2 w-full rounded-full" />
                  <div className="grid grid-cols-2 gap-4">
                    {Array.from({ length: 2 }).map((_, index) => (
                      <div key={index} className="flex flex-col gap-1">
                        <Skeleton className="h-4 w-16" />
                        <Skeleton className="h-7 w-10" />
                        <Skeleton className="h-4 w-20" />
                      </div>
                    ))}
                  </div>
                  <Skeleton className="h-8 w-full" />
                </div>
              </div>
            </div>
          </div>
        </Main>
      }
    >
      <StoreAnalytics {...props} />
    </Suspense>
  );
}

async function StoreAnalytics({ params, searchParams }: AnalyticsPageProps) {
  const [{ slug }, search] = await Promise.all([params, searchParams]);
  const range = salesRangeParser.parseServerSide(search.range);
  const [store, db, cookieStore] = await Promise.all([
    requireStoreAccess(slug, "analytics"),
    getDb(),
    cookies(),
  ]);
  const timeZone = parseTimeZone(cookieStore.get(timeZoneCookie)?.value);
  const analytics = await getStoreAnalytics(db, store, { range, timeZone });
  const { totals, previousTotals, currency } = {
    ...analytics,
    currency: store.currency,
  };
  const period = getPeriodName(range);
  const money = (amount: number) => formatPrice(amount, currency, "en");
  const refundRate = totals.gross > 0 ? totals.refunded / totals.gross : 0;
  const discountedOrders = analytics.discountCodes.reduce(
    (sum, row) => sum + row.orders,
    0,
  );
  const buyerCount =
    analytics.buyers.new.buyers + analytics.buyers.returning.buyers;

  const stats = [
    {
      label: "Sales",
      value: money(totals.gross),
      change: getChange(totals.gross, previousTotals.gross),
      isGood: true,
      note: (
        <>
          <Link
            href={getOrdersHref(
              store.slug,
              analytics.firstDay,
              analytics.lastDay,
            )}
            className="underline underline-offset-2 hover:text-foreground"
          >
            {ordersLabel(totals.orders)}
          </Link>
          , before refunds
        </>
      ),
    },
    {
      label: "Discounts",
      value: money(totals.discounts),
      change: getChange(totals.discounts, previousTotals.discounts),
      isGood: false,
      note: `On ${ordersLabel(discountedOrders)}`,
    },
    {
      label: "Refunded",
      value: money(totals.refunded),
      change: getChange(totals.refunded, previousTotals.refunded),
      isGood: false,
      note: `${isolate(percentFormatter.format(refundRate))} of sales`,
    },
    {
      label: "Net sales",
      value: money(totals.net),
      change: getChange(totals.net, previousTotals.net),
      isGood: true,
      note: "After refunds",
    },
  ];

  return (
    <Main className="group/overview mx-auto flex w-full max-w-5xl flex-col gap-6 md:gap-8">
      <PageHeader
        title="Analytics"
        description={`${getSalesRangeDescription(range, analytics.firstDay)} · prices in ${currency.toUpperCase()}`}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SalesRangePicker timeZone={timeZone} />
        {totals.orders > 0 ? <SalesRangeLegend range={range} /> : null}
      </div>

      {totals.orders === 0 ? (
        <div className="flex flex-col gap-1 rounded-xl border border-dashed p-8">
          <h2 className={headingClassName}>
            No orders {getCurrentPeriod(range)}
          </h2>
          <p className="text-sm leading-5 text-muted-foreground">
            {previousTotals.orders > 0
              ? `There were ${previousTotals.orders} in the ${period} before. Pick a longer range to compare.`
              : "Best sellers, where sales come from, discounts and refunds show up here once orders are paid."}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-8 transition-opacity group-has-aria-busy/overview:opacity-60 md:gap-10">
          <dl className="grid grid-cols-2 border-y border-border lg:grid-cols-4">
            {stats.map((stat, index) => (
              <div
                key={stat.label}
                className={cn(
                  "flex flex-col gap-1.5 py-5",
                  index % 2 === 0 ? "pe-4 sm:pe-6" : "border-s ps-4 sm:px-6",
                  index >= 2 && "border-t lg:border-t-0",
                  index === 2 && "lg:border-s lg:px-6",
                  index === 3 && "lg:pe-0",
                )}
              >
                <dt className="text-[0.8125rem] leading-4 text-muted-foreground">
                  {stat.label}
                </dt>
                <dd className={amountClassName}>{stat.value}</dd>
                <dd className="text-xs leading-4 text-muted-foreground">
                  {stat.change ? (
                    <span
                      className={cn(
                        stat.change.pct !== 0 &&
                          stat.change.pct > 0 === stat.isGood &&
                          "text-emerald-800 dark:text-emerald-300",
                      )}
                    >
                      <bdi>
                        {stat.change.text} from the {period} before
                      </bdi>
                    </span>
                  ) : (
                    <bdi>{stat.note}</bdi>
                  )}
                </dd>
                {stat.change ? (
                  <dd className="text-xs leading-4 text-muted-foreground">
                    <bdi>{stat.note}</bdi>
                  </dd>
                ) : null}
              </div>
            ))}
          </dl>

          <section
            aria-labelledby="best-sellers-heading"
            className="flex flex-col gap-3"
          >
            <h2 id="best-sellers-heading" className={headingClassName}>
              Best sellers
            </h2>
            <BestSellers
              bestSellers={analytics.bestSellers}
              currency={currency}
            />
            <p className="text-xs leading-4 text-muted-foreground">
              Revenue is item prices before order discounts, less refunded
              items.
            </p>
          </section>

          <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-3 lg:gap-10">
            <section
              aria-labelledby="countries-heading"
              className="flex min-w-0 flex-col gap-3"
            >
              <h2 id="countries-heading" className={headingClassName}>
                By country
              </h2>
              <RankedList
                emptyText="No sales in this range."
                items={analytics.countries.slice(0, 8).map((row) => ({
                  key: row.country ?? "none",
                  label: getRegionName(row.country),
                  value: row.net,
                  valueText: money(row.net),
                  note: ordersLabel(row.orders),
                }))}
              />
            </section>
            <section
              aria-labelledby="languages-heading"
              className="flex min-w-0 flex-col gap-3"
            >
              <h2 id="languages-heading" className={headingClassName}>
                By store language
              </h2>
              <RankedList
                emptyText="No sales in this range."
                items={analytics.languages.map((row) => ({
                  key: row.locale,
                  label: languageNames.of(row.locale) ?? row.locale,
                  value: row.net,
                  valueText: money(row.net),
                  note: ordersLabel(row.orders),
                }))}
              />
            </section>
            <section
              aria-labelledby="collections-heading"
              className="flex min-w-0 flex-col gap-3"
            >
              <h2 id="collections-heading" className={headingClassName}>
                By collection
              </h2>
              <RankedList
                emptyText="No collection sold in this range."
                items={analytics.collections.slice(0, 8).map((row) => ({
                  key: row.collectionId,
                  label: row.name ?? "Untitled collection",
                  value: row.revenue,
                  valueText: money(row.revenue),
                  note: ordersLabel(row.orders),
                }))}
              />
            </section>
          </div>
          <p className="-mt-4 text-xs leading-4 text-muted-foreground md:-mt-6">
            Country and language show net sales and orders. Collections show
            item sales before discounts, and a product in two collections counts
            in both.
          </p>

          <div className="grid gap-8 lg:grid-cols-2 lg:gap-10">
            <section
              aria-labelledby="refunds-heading"
              className="flex min-w-0 flex-col gap-3"
            >
              <h2 id="refunds-heading" className={headingClassName}>
                Refunded
              </h2>
              <TrendChart
                label={`Refunded per ${analytics.unit} by order date, last ${period} and the ${period} before`}
                format="money"
                variant="bar"
                currency={currency}
                data={analytics.series.map((point) => ({
                  key: point.key,
                  previousKey: point.previousKey,
                  value: point.refunded,
                  previousValue: point.previousRefunded,
                }))}
              />
            </section>
            <section
              aria-labelledby="refund-rate-heading"
              className="flex min-w-0 flex-col gap-3"
            >
              <h2 id="refund-rate-heading" className={headingClassName}>
                Refund rate
              </h2>
              <TrendChart
                label={`Share of sales refunded per ${analytics.unit}, last ${period} and the ${period} before`}
                format="percent"
                currency={currency}
                data={analytics.series.map((point) => ({
                  key: point.key,
                  previousKey: point.previousKey,
                  value: point.gross > 0 ? point.refunded / point.gross : 0,
                  previousValue:
                    point.previousGross > 0
                      ? point.previousRefunded / point.previousGross
                      : 0,
                }))}
              />
            </section>
          </div>

          <div className="grid gap-8 lg:grid-cols-3 lg:gap-10">
            <section
              aria-labelledby="discount-codes-heading"
              className="flex min-w-0 flex-col gap-3 lg:col-span-2"
            >
              <h2 id="discount-codes-heading" className={headingClassName}>
                Discount codes
              </h2>
              {analytics.discountCodes.length === 0 ? (
                <p className="border-y border-border py-6 text-sm text-muted-foreground">
                  No discount codes were used in this range.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Code</TableHead>
                      <TableHead className="text-end">Orders</TableHead>
                      <TableHead className="text-end">Net sales</TableHead>
                      <TableHead className="text-end">Given away</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {analytics.discountCodes.map((row) => (
                      <TableRow key={row.code}>
                        <TableCell className="font-mono" translate="no">
                          {row.code}
                        </TableCell>
                        <TableCell className="text-end font-mono tabular-nums">
                          {row.orders}
                        </TableCell>
                        <TableCell className="text-end font-mono tabular-nums">
                          {money(row.net)}
                        </TableCell>
                        <TableCell className="text-end font-mono tabular-nums">
                          {money(row.discount)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </section>
            <section
              aria-labelledby="buyers-heading"
              className="flex min-w-0 flex-col gap-3"
            >
              <h2 id="buyers-heading" className={headingClassName}>
                New and returning buyers
              </h2>
              {buyerCount === 0 ? (
                <p className="border-y border-border py-6 text-sm text-muted-foreground">
                  No buyer emails in this range.
                </p>
              ) : (
                <div className="flex flex-col gap-4 border-t border-border pt-4">
                  <div
                    aria-hidden="true"
                    className="flex h-2 gap-0.5 overflow-hidden rounded-full"
                  >
                    <span
                      className="bg-cobalt"
                      style={{
                        flexGrow: analytics.buyers.new.buyers,
                      }}
                    />
                    <span
                      className="bg-muted-foreground/40"
                      style={{
                        flexGrow: analytics.buyers.returning.buyers,
                      }}
                    />
                  </div>
                  <dl className="grid grid-cols-2 gap-4">
                    {(
                      [
                        ["New", analytics.buyers.new, "bg-cobalt"],
                        [
                          "Returning",
                          analytics.buyers.returning,
                          "bg-muted-foreground/40",
                        ],
                      ] as const
                    ).map(([label, group, swatch]) => (
                      <div key={label} className="flex flex-col gap-1">
                        <dt className="flex items-center gap-1.5 text-[0.8125rem] leading-4 text-muted-foreground">
                          <span
                            aria-hidden="true"
                            className={cn("size-2 rounded-xs", swatch)}
                          />
                          {label}
                        </dt>
                        <dd className="font-mono text-xl leading-7 font-medium tracking-[-0.03em] text-foreground tabular-nums">
                          {group.buyers}
                        </dd>
                        <dd className="text-xs leading-4 text-muted-foreground">
                          <bdi>{money(group.net)} net</bdi>
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <p className="text-xs leading-4 text-muted-foreground">
                    Buyers are matched by email. Returning buyers paid for an
                    order before this range.
                  </p>
                </div>
              )}
            </section>
          </div>
        </div>
      )}
    </Main>
  );
}
