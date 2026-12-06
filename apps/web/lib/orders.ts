import type { OrderStatus } from "@skateshop/db/orders";

export type OrderStatusFilter = "all" | OrderStatus;

const validStatusFilters = new Set<OrderStatusFilter>([
  "all",
  "paid",
  "pending",
  "canceled",
  "fulfilled",
  "refunded",
]);

export function parseOrderStatusFilter(
  value: string | string[] | undefined,
): OrderStatusFilter {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw && validStatusFilters.has(raw as OrderStatusFilter)) {
    return raw as OrderStatusFilter;
  }
  return "all";
}

export function formatOrderNumber(id: string) {
  return `#${id.slice(0, 8).toUpperCase()}`;
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isOrderId(value: string) {
  return uuidPattern.test(value);
}

export function truncateStripeId(id: string) {
  if (id.length <= 16) return id;
  return `${id.slice(0, 8)}…${id.slice(-4)}`;
}

export function getStripeOrderDashboardUrl(order: {
  stripeAccountId: string;
  stripePaymentIntentId: string | null;
  stripeCheckoutSessionId: string;
  isTestMode?: boolean;
}) {
  const isTest =
    order.isTestMode ??
    (
      process.env.STRIPE_SECRET_KEY ??
      process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ??
      ""
    ).includes("_test_");
  const base = `https://dashboard.stripe.com/${encodeURIComponent(order.stripeAccountId)}${isTest ? "/test" : ""}`;
  if (order.stripePaymentIntentId) {
    return `${base}/payments/${encodeURIComponent(order.stripePaymentIntentId)}`;
  }
  return `${base}/checkout/sessions/${encodeURIComponent(order.stripeCheckoutSessionId)}`;
}

const statusLabels: Record<OrderStatus, string> = {
  pending: "Pending",
  paid: "Paid",
  fulfilled: "Fulfilled",
  canceled: "Canceled",
  refunded: "Refunded",
};

export function getOrderStatusLabel(status: OrderStatus) {
  return statusLabels[status];
}

function isSameUtcDay(a: Date, b: Date) {
  return (
    a.getUTCFullYear() === b.getUTCFullYear() &&
    a.getUTCMonth() === b.getUTCMonth() &&
    a.getUTCDate() === b.getUTCDate()
  );
}

const timeFormatter = new Intl.DateTimeFormat("en-US", {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZone: "UTC",
});

const shortDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

const fullDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

function formatClock(date: Date) {
  return timeFormatter.format(date).toLowerCase();
}

export function formatOrderDate(date: Date, now: Date = new Date()) {
  if (isSameUtcDay(date, now)) {
    return `Today, ${formatClock(date)}`;
  }
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  if (isSameUtcDay(date, yesterday)) {
    return "Yesterday";
  }
  if (date.getUTCFullYear() === now.getUTCFullYear()) {
    return shortDateFormatter.format(date);
  }
  return fullDateFormatter.format(date);
}

export function formatOrderDateTime(date: Date, now: Date = new Date()) {
  if (isSameUtcDay(date, now)) {
    return `Today at ${formatClock(date)}`;
  }
  const yesterday = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  if (isSameUtcDay(date, yesterday)) {
    return `Yesterday at ${formatClock(date)}`;
  }
  const day =
    date.getUTCFullYear() === now.getUTCFullYear()
      ? shortDateFormatter.format(date)
      : fullDateFormatter.format(date);
  return `${day} at ${formatClock(date)}`;
}
