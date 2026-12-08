import type { SalesRange } from "@skateshop/db/sales-window";

import { isolate } from "./format.ts";
import { getCurrentPeriod, getPeriodName } from "./sales-range.ts";

interface SalesSummary {
  range: SalesRange;
  sales: number;
  previousSales: number;
  orders: number;
  totalPaidOrders: number;
}

export function getChange(current: number, previous: number) {
  if (previous <= 0) return null;
  const pct = Math.round(((current - previous) / previous) * 100);
  const sign = pct > 0 ? "+" : pct < 0 ? "−" : "";
  return { text: isolate(`${sign}${Math.abs(pct)}%`), pct };
}

export function getSalesDelta(summary: SalesSummary) {
  const { range, sales, previousSales, orders, totalPaidOrders } = summary;
  const period = getPeriodName(range);
  const change = getChange(sales, previousSales);
  if (change) {
    return {
      text: `${change.text} from the ${period} before`,
      isPositive: change.pct > 0,
    };
  }
  if (sales > 0) {
    return {
      text:
        totalPaidOrders > orders
          ? `None in the ${period} before`
          : "Your first sales",
      isPositive: true,
    };
  }
  return {
    text:
      totalPaidOrders > 0
        ? `No sales ${getCurrentPeriod(range)}`
        : "No paid sales yet",
    isPositive: false,
  };
}

export function getAverageOrderNote(summary: {
  range: SalesRange;
  orders: number;
  items: number;
  totalPaidOrders: number;
}) {
  if (summary.orders > 0) {
    return `${(summary.items / summary.orders).toFixed(1)} items per order`;
  }
  return summary.totalPaidOrders > 0
    ? `No orders ${getCurrentPeriod(summary.range)}`
    : "No paid orders yet";
}
