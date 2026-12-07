import type { OrderStatus } from "@skateshop/db/orders";

export function formatOrderNumber(id: string) {
  return `#${id.slice(0, 8).toUpperCase()}`;
}

const uuidPattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isOrderId(value: string) {
  return uuidPattern.test(value);
}

export function formatCityLine(address: {
  city: string;
  state?: string;
  postalCode: string;
  country: string;
}) {
  const { city, state, postalCode } = address;
  switch (address.country.toUpperCase()) {
    case "US":
    case "CA":
      return [[city, state].filter(Boolean).join(", "), postalCode]
        .filter(Boolean)
        .join(" ");
    case "AU":
    case "GB":
      return [city, state, postalCode].filter(Boolean).join(" ");
    default:
      return [postalCode, city, state].filter(Boolean).join(" ");
  }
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

function getCalendarDay(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    timeZone,
  }).formatToParts(date);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value);
  return Date.UTC(part("year"), part("month") - 1, part("day"));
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
  const day = getCalendarDay(date, timeZone);
  const today = getCalendarDay(now, timeZone);
  if (day === today) return "today";
  if (day === today - 24 * 60 * 60 * 1000) return "yesterday";
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year:
      new Date(day).getUTCFullYear() === new Date(today).getUTCFullYear()
        ? undefined
        : "numeric",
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
