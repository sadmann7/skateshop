interface SalesSummary {
  sales30d: number;
  salesPrev30d: number;
  orders30d: number;
  totalPaidOrders: number;
}

export function getSalesDelta(summary: SalesSummary) {
  const { sales30d, salesPrev30d, orders30d, totalPaidOrders } = summary;
  if (salesPrev30d > 0) {
    const pct = Math.round(((sales30d - salesPrev30d) / salesPrev30d) * 100);
    const sign = pct > 0 ? "+" : pct < 0 ? "−" : "";
    return {
      text: `${sign}${Math.abs(pct)}% from the 30 days before`,
      isPositive: pct > 0,
    };
  }
  if (sales30d > 0) {
    return {
      text:
        totalPaidOrders > orders30d
          ? "None in the 30 days before"
          : "Your first sales",
      isPositive: true,
    };
  }
  return {
    text:
      totalPaidOrders > 0
        ? "No sales in the last 30 days"
        : "No paid sales yet",
    isPositive: false,
  };
}

export function getAverageOrderNote(summary: {
  orders30d: number;
  items30d: number;
  totalPaidOrders: number;
}) {
  if (summary.orders30d > 0) {
    return `${(summary.items30d / summary.orders30d).toFixed(1)} items per order`;
  }
  return summary.totalPaidOrders > 0
    ? "No orders in the last 30 days"
    : "No paid orders yet";
}
