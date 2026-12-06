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

function getDayParts(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    timeZone,
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";
  return {
    year: part("year"),
    day: `${part("year")}-${part("month")}-${part("day")}`,
  };
}

function formatClock(date: Date, timeZone: string) {
  return new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone,
  })
    .format(date)
    .toLowerCase();
}

function getRelativeDay(date: Date, now: Date, timeZone: string) {
  const day = getDayParts(date, timeZone);
  const today = getDayParts(now, timeZone);
  if (day.day === today.day) return "today";
  const yesterday = getDayParts(
    new Date(now.getTime() - 24 * 60 * 60 * 1000),
    timeZone,
  );
  if (day.day === yesterday.day) return "yesterday";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: day.year === today.year ? undefined : "numeric",
    timeZone,
  }).format(date);
}

export function formatOrderDate(
  date: Date,
  now: Date = new Date(),
  timeZone = "UTC",
) {
  const day = getRelativeDay(date, now, timeZone);
  if (day === "today") return `Today, ${formatClock(date, timeZone)}`;
  if (day === "yesterday") return "Yesterday";
  return day;
}

export function formatOrderDateTime(
  date: Date,
  now: Date = new Date(),
  timeZone = "UTC",
) {
  const day = getRelativeDay(date, now, timeZone);
  const label =
    day === "today" ? "Today" : day === "yesterday" ? "Yesterday" : day;
  return `${label} at ${formatClock(date, timeZone)}`;
}
