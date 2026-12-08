import type { ListStoreCustomersOptions } from "@skateshop/db/customers";

import {
  createDataTableConfig,
  type InferDataTableQuery,
} from "@skateshop/ui/lib/data-table-config";

import { getDateRange } from "../orders/orders-table-config.ts";

export const customersTableConfig = createDataTableConfig({
  columns: {
    customer: {},
    country: { variant: "select" },
    orders: {},
    spent: {},
    lastOrder: { variant: "date" },
  },
  defaultSorting: [{ id: "lastOrder", desc: true }],
  defaultPageSize: 20,
});

const countryCode = /^[A-Z]{2}$/;

export function getCustomersListOptions(
  query: InferDataTableQuery<typeof customersTableConfig>,
  timeZone = "UTC",
): ListStoreCustomersOptions {
  const options: ListStoreCustomersOptions = {
    page: query.page,
    perPage: query.perPage,
    sorting: query.sorting,
    query: query.globalFilter,
  };

  for (const filter of query.filters) {
    if (
      filter.id === "country" &&
      (filter.operator === "inArray" || filter.operator === "eq")
    ) {
      const values = Array.isArray(filter.value)
        ? filter.value
        : [filter.value];
      options.countries = values
        .map((value) => value.toUpperCase())
        .filter((value) => countryCode.test(value));
    }
    if (filter.id === "lastOrder") {
      const range = getDateRange(filter.operator, filter.value, timeZone);
      if (range) Object.assign(options, range);
    }
  }

  return options;
}
