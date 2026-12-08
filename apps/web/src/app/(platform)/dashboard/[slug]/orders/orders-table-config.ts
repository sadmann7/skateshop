import type { ListStoreOrdersOptions, OrderStatus } from "@skateshop/db/orders";

import {
  createDataTableConfig,
  type InferDataTableQuery,
} from "@skateshop/ui/lib/data-table-config";
import { parseFilterDate } from "@skateshop/ui/lib/data-table-utils";

import { getDayStart, getNextDayStart } from "../../../../../lib/time-zone.ts";

export const orderStatuses = [
  "paid",
  "pending",
  "fulfilled",
  "canceled",
  "refunded",
] as const satisfies readonly OrderStatus[];

export const ordersTableConfig = createDataTableConfig({
  columns: {
    number: { enableSorting: false },
    date: { variant: "date" },
    buyer: {},
    status: { variant: "select" },
    total: {},
  },
  defaultSorting: [{ id: "date", desc: true }],
  defaultPageSize: 20,
});

export function getOrdersListOptions(
  query: InferDataTableQuery<typeof ordersTableConfig>,
  timeZone = "UTC",
): ListStoreOrdersOptions {
  const options: ListStoreOrdersOptions = {
    page: query.page,
    perPage: query.perPage,
    sorting: query.sorting,
    query: query.globalFilter,
    timeZone,
  };

  for (const filter of query.filters) {
    if (
      filter.id === "status" &&
      (filter.operator === "inArray" || filter.operator === "eq")
    ) {
      const values = Array.isArray(filter.value)
        ? filter.value
        : [filter.value];
      options.statuses = orderStatuses.filter((status) =>
        values.includes(status),
      );
    }
    if (filter.id === "date") {
      const range = getDateRange(filter.operator, filter.value, timeZone);
      if (range) Object.assign(options, range);
    }
  }

  return options;
}

export function getDateRange(
  operator: string,
  value: string | string[],
  timeZone: string,
) {
  const [first, last] = Array.isArray(value) ? value : [value, value];
  const start = getUtcDay(first);
  const end = getUtcDay(last);
  if (operator === "eq" && start !== undefined) {
    return {
      from: new Date(getDayStart(start, timeZone)),
      to: new Date(getNextDayStart(start, timeZone)),
    };
  }
  if (operator === "isBetween" && (start !== undefined || end !== undefined)) {
    const from = start ?? end;
    const to = end ?? start;
    if (from === undefined || to === undefined) return undefined;
    return {
      from: new Date(getDayStart(Math.min(from, to), timeZone)),
      to: new Date(getNextDayStart(Math.max(from, to), timeZone)),
    };
  }
  return undefined;
}

function getUtcDay(value: string | undefined) {
  const date = parseFilterDate(value);
  if (!date || date.getFullYear() < 1 || date.getFullYear() > 9999) {
    return undefined;
  }
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}
