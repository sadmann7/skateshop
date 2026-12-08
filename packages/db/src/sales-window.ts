import { getCalendarDay, getDayStart } from "./time-zone.ts";

export const dayMs = 24 * 60 * 60 * 1000;

export const salesRanges = ["7d", "30d", "90d", "12m", "last-month"] as const;

export type SalesRange = (typeof salesRanges)[number];

export const defaultSalesRange: SalesRange = "30d";

function addUtcMonths(utcMidnight: number, months: number) {
  const date = new Date(utcMidnight);
  return Date.UTC(
    date.getUTCFullYear(),
    date.getUTCMonth() + months,
    date.getUTCDate(),
  );
}

function getMonthStart(utcMidnight: number, months = 0) {
  const date = new Date(utcMidnight);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1);
}

function dayKey(utcMidnight: number) {
  return new Date(utcMidnight).toISOString().slice(0, 10);
}

export interface SalesBucket {
  key: string;
  /** The bucket the chart compares this one with, or null when the period before is shorter. */
  previousKey: string | null;
}

export interface SalesWindow {
  unit: "day" | "month";
  timeZone: string;
  start: Date;
  end: Date;
  previousStart: Date;
  previousEnd: Date;
  /** First calendar day of the window, as YYYY-MM-DD. */
  firstDay: string;
  /** Last calendar day of the window, as YYYY-MM-DD. */
  lastDay: string;
  buckets: SalesBucket[];
}

/** Returns the window of a sales range in a time zone and the equally long one right before it, split into day or month buckets. */
export function getSalesWindow(
  range: SalesRange,
  now: Date,
  timeZone = "UTC",
): SalesWindow {
  const today = getCalendarDay(now, timeZone);
  const startOf = (utcMidnight: number) =>
    new Date(getDayStart(utcMidnight, timeZone));

  if (range === "12m") {
    const first = getMonthStart(today, -11);
    const buckets = Array.from({ length: 12 }, (_, index) => {
      const month = getMonthStart(first, index);
      return {
        key: dayKey(month).slice(0, 7),
        previousKey: dayKey(addUtcMonths(month, -12)).slice(0, 7),
      };
    });
    return {
      unit: "month",
      timeZone,
      start: startOf(first),
      end: startOf(today + dayMs),
      previousStart: startOf(addUtcMonths(first, -12)),
      previousEnd: startOf(addUtcMonths(today + dayMs, -12)),
      firstDay: dayKey(first),
      lastDay: dayKey(today),
      buckets,
    };
  }

  if (range === "last-month") {
    const first = getMonthStart(today, -1);
    const next = getMonthStart(today);
    const previousFirst = getMonthStart(today, -2);
    const days = Math.round((next - first) / dayMs);
    const previousDays = Math.round((first - previousFirst) / dayMs);
    const buckets = Array.from({ length: days }, (_, index) => ({
      key: dayKey(first + index * dayMs),
      previousKey:
        index < previousDays ? dayKey(previousFirst + index * dayMs) : null,
    }));
    return {
      unit: "day",
      timeZone,
      start: startOf(first),
      end: startOf(next),
      previousStart: startOf(previousFirst),
      previousEnd: startOf(first),
      firstDay: dayKey(first),
      lastDay: dayKey(next - dayMs),
      buckets,
    };
  }

  const days = range === "7d" ? 7 : range === "30d" ? 30 : 90;
  const span = days * dayMs;
  const first = today - (days - 1) * dayMs;
  const buckets = Array.from({ length: days }, (_, index) => {
    const day = first + index * dayMs;
    return { key: dayKey(day), previousKey: dayKey(day - span) };
  });
  return {
    unit: "day",
    timeZone,
    start: startOf(first),
    end: startOf(today + dayMs),
    previousStart: startOf(first - span),
    previousEnd: startOf(first),
    firstDay: dayKey(first),
    lastDay: dayKey(today),
    buckets,
  };
}
