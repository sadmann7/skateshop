export const dayMs = 24 * 60 * 60 * 1000;

export const salesRanges = ["7d", "30d", "90d", "12m"] as const;

export type SalesRange = (typeof salesRanges)[number];

export const defaultSalesRange: SalesRange = "30d";

export function startOfUtcDay(date: Date) {
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
}

export function getLast30Days(now: Date) {
  const todayStart = startOfUtcDay(now);
  return {
    start: new Date(todayStart.getTime() - 29 * dayMs),
    end: new Date(todayStart.getTime() + dayMs),
  };
}

function addUtcMonths(date: Date, months: number) {
  return new Date(
    Date.UTC(
      date.getUTCFullYear(),
      date.getUTCMonth() + months,
      date.getUTCDate(),
    ),
  );
}

export interface SalesBucket {
  key: string;
  previousKey: string;
}

export interface SalesWindow {
  unit: "day" | "month";
  start: Date;
  end: Date;
  previousStart: Date;
  previousEnd: Date;
  buckets: SalesBucket[];
}

/** UTC window for a sales range and the equally long window right before it, split into day or month buckets. */
export function getSalesWindow(range: SalesRange, now: Date): SalesWindow {
  const todayStart = startOfUtcDay(now);
  const end = new Date(todayStart.getTime() + dayMs);

  if (range === "12m") {
    const start = new Date(
      Date.UTC(todayStart.getUTCFullYear(), todayStart.getUTCMonth() - 11, 1),
    );
    const buckets = Array.from({ length: 12 }, (_, index) => {
      const month = addUtcMonths(start, index);
      return {
        key: month.toISOString().slice(0, 7),
        previousKey: addUtcMonths(month, -12).toISOString().slice(0, 7),
      };
    });
    return {
      unit: "month",
      start,
      end,
      previousStart: addUtcMonths(start, -12),
      previousEnd: addUtcMonths(end, -12),
      buckets,
    };
  }

  const days = range === "7d" ? 7 : range === "30d" ? 30 : 90;
  const span = days * dayMs;
  const start = new Date(end.getTime() - span);
  const buckets = Array.from({ length: days }, (_, index) => {
    const day = new Date(start.getTime() + index * dayMs);
    return {
      key: day.toISOString().slice(0, 10),
      previousKey: new Date(day.getTime() - span).toISOString().slice(0, 10),
    };
  });
  return {
    unit: "day",
    start,
    end,
    previousStart: new Date(start.getTime() - span),
    previousEnd: start,
    buckets,
  };
}
