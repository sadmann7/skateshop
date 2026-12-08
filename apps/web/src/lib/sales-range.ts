import {
  defaultSalesRange,
  type SalesRange,
  salesRanges,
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
];

const periodNames: Record<SalesRange, string> = {
  "7d": "7 days",
  "30d": "30 days",
  "90d": "90 days",
  "12m": "12 months",
};

export function getSalesRangeDescription(range: SalesRange) {
  return `Last ${periodNames[range]}`;
}

export function getPeriodName(range: SalesRange) {
  return periodNames[range];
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

/** Short axis label for a `YYYY-MM-DD` or `YYYY-MM` bucket key. */
export function formatBucketTick(key: string) {
  const date = bucketDate(key);
  return key.length === 7
    ? monthFormatter.format(date)
    : dayFormatter.format(date);
}

/** Full label for a `YYYY-MM-DD` or `YYYY-MM` bucket key, with the year. */
export function formatBucketLabel(key: string) {
  const date = bucketDate(key);
  return key.length === 7
    ? monthWithYearFormatter.format(date)
    : dayWithYearFormatter.format(date);
}
