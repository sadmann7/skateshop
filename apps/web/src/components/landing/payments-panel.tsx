import { cn } from "@skateshop/ui/lib/utils";

import {
  OverviewStat,
  overviewStatCellClassNames,
  overviewStatsGridClassName,
} from "@/app/(platform)/dashboard/[slug]/overview-stat";
import { formatPrice } from "@/lib/format";
import { getChange, getSalesDelta } from "@/lib/overview";

import { demoCurrency, demoSalesSeries } from "./demo-data";
import { LazySparkline, LazyTrendChart } from "./lazy-charts";

function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0);
}

function price(amount: number) {
  return formatPrice(amount, demoCurrency, "en");
}

const sales = sum(demoSalesSeries.map((point) => point.sales));
const previousSales = sum(demoSalesSeries.map((point) => point.previousSales));
const orders = sum(demoSalesSeries.map((point) => point.orders));
const previousOrders = sum(
  demoSalesSeries.map((point) => point.previousOrders),
);
const average = Math.round(sales / orders);
const previousAverage = Math.round(previousSales / previousOrders);
const balance = 128_415;

export function PaymentsPanel() {
  const salesDelta = getSalesDelta({
    range: "30d",
    sales,
    previousSales,
    orders,
    totalPaidOrders: orders + previousOrders,
  });
  const ordersChange = getChange(orders, previousOrders);
  const averageChange = getChange(average, previousAverage);

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-6 md:gap-8 xl:p-8">
      <dl className={overviewStatsGridClassName}>
        <OverviewStat
          className={overviewStatCellClassNames[0]}
          label="Net sales"
          amount={price(sales)}
          note={salesDelta.text}
          isPositive={salesDelta.isPositive}
          trend={
            <LazySparkline
              values={demoSalesSeries.map((point) => point.sales)}
            />
          }
        />
        <OverviewStat
          className={cn(overviewStatCellClassNames[1], "max-sm:hidden")}
          label="Orders"
          amount={orders}
          note={
            ordersChange ? `${ordersChange.text} from the 30 days before` : null
          }
          isPositive={Boolean(ordersChange && ordersChange.pct > 0)}
          trend={
            <LazySparkline
              values={demoSalesSeries.map((point) => point.orders)}
            />
          }
        />
        <OverviewStat
          className={cn(overviewStatCellClassNames[2], "max-sm:hidden")}
          label="Average order"
          amount={price(average)}
          note={
            averageChange
              ? `${averageChange.text} from the 30 days before`
              : null
          }
          isPositive={Boolean(averageChange && averageChange.pct > 0)}
          trend={
            <LazySparkline
              values={demoSalesSeries.map((point) =>
                Math.round(point.sales / Math.max(point.orders, 1)),
              )}
            />
          }
        />
        <OverviewStat
          className={cn(overviewStatCellClassNames[3], "max-sm:border-t-0")}
          label="Stripe balance"
          amount={price(balance)}
          note="Next payout Dec 17"
        />
      </dl>
      <LazyTrendChart
        label="Net sales per day, last 30 days and the 30 days before"
        format="money"
        currency={demoCurrency}
        data={demoSalesSeries.map((point) => ({
          key: point.key,
          previousKey: point.previousKey,
          value: point.sales,
          previousValue: point.previousSales,
        }))}
      />
    </div>
  );
}
