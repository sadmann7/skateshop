import {
  defaultSalesRange,
  type SalesRange,
  salesRanges,
  soldOrderStatuses,
} from "@skateshop/db/sales-window";
import { parseAsStringLiteral } from "nuqs/server";

export const salesRangeParser = parseAsStringLiteral(salesRanges)
  .withDefault(defaultSalesRange)
  .withOptions({ shallow: false, scroll: false });

export const salesRangeOptions: {
  value: SalesRange;
  label: string;
  description: string;
}[] = [
  { value: "7d", label: "7D", description: "Last 7 days" },
  { value: "30d", label: "30D", description: "Last 30 days" },
  { value: "90d", label: "90D", description: "Last 90 days" },
  { value: "12m", label: "12M", description: "Last 12 months" },
  {
    value: "last-month",
    label: "Last month",
    description: "Last calendar month",
  },
];

const periodNames: Record<SalesRange, string> = {
  "7d": "7 days",
  "30d": "30 days",
  "90d": "90 days",
  "12m": "12 months",
  "last-month": "month",
};

const monthNameFormatter = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

export function getSalesRangeDescription(range: SalesRange, firstDay: string) {
  if (range === "last-month") {
    return monthNameFormatter.format(new Date(`${firstDay}T00:00:00Z`));
  }
  return `Last ${periodNames[range]}`;
}

export function getPeriodName(range: SalesRange) {
  return periodNames[range];
}

export function getCurrentPeriod(range: SalesRange) {
  return range === "last-month"
    ? "last month"
    : `in the last ${periodNames[range]}`;
}

export function getOrdersHref(slug: string, firstDay: string, lastDay: string) {
  return `/dashboard/${slug}/orders?date=${firstDay},${lastDay}&status=${soldOrderStatuses.join(",")}`;
}

const dayFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const dayWithYearFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});
const monthFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  timeZone: "UTC",
});
const monthWithYearFormatter = new Intl.DateTimeFormat("en-US", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function bucketDate(key: string) {
  return new Date(
    key.length === 7 ? `${key}-01T00:00:00Z` : `${key}T00:00:00Z`,
  );
}

export function formatBucketTick(key: string) {
  const date = bucketDate(key);
  return key.length === 7
    ? monthFormatter.format(date)
    : dayFormatter.format(date);
}

export function formatBucketLabel(key: string) {
  const date = bucketDate(key);
  return key.length === 7
    ? monthWithYearFormatter.format(date)
    : dayWithYearFormatter.format(date);
}

const calendarDayFormatter = (timeZone: string) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });

export function getCalendarRange(from: Date, to: Date, timeZone: string) {
  const format = calendarDayFormatter(timeZone);
  const firstDay = format.format(from);
  const lastDay = format.format(new Date(to.getTime() - 1));
  const nextDay = format.format(to);
  const isWholeMonth =
    firstDay.endsWith("-01") &&
    nextDay.endsWith("-01") &&
    firstDay.slice(0, 7) === lastDay.slice(0, 7);
  return { firstDay, lastDay, isWholeMonth };
}

const shortDayFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export function describeDateFilter(from: Date, to: Date, timeZone: string) {
  const { firstDay, lastDay, isWholeMonth } = getCalendarRange(
    from,
    to,
    timeZone,
  );
  const first = new Date(`${firstDay}T00:00:00Z`);
  if (isWholeMonth) return `in ${monthNameFormatter.format(first)}`;
  if (firstDay === lastDay) return `on ${formatBucketLabel(firstDay)}`;
  const start =
    firstDay.slice(0, 4) === lastDay.slice(0, 4)
      ? shortDayFormatter.format(first)
      : formatBucketLabel(firstDay);
  return `from ${start} to ${formatBucketLabel(lastDay)}`;
}
