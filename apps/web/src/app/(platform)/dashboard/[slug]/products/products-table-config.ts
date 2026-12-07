import type { ListOwnerProductsOptions } from "@skateshop/db/catalog";

import {
  createDataTableConfig,
  type InferDataTableQuery,
} from "@skateshop/ui/lib/data-table-config";

export const productStatuses = ["active", "draft", "archived"] as const;

export type ProductStatus = (typeof productStatuses)[number];

export const productsTableConfig = createDataTableConfig({
  columns: {
    name: { variant: "text" },
    status: { variant: "select" },
    price: {},
    inventory: {},
    updatedAt: {},
  },
  defaultSorting: [{ id: "updatedAt", desc: true }],
  enableGlobalFilter: false,
});

export function getProductsListOptions(
  query: InferDataTableQuery<typeof productsTableConfig>,
  locale: string,
): ListOwnerProductsOptions {
  const options: ListOwnerProductsOptions = {
    locale,
    page: query.page,
    perPage: query.perPage,
    sorting: query.sorting,
  };

  for (const filter of query.filters) {
    if (filter.id === "name" && filter.operator === "iLike") {
      options.name = String(filter.value);
    }
    if (
      filter.id === "status" &&
      (filter.operator === "inArray" || filter.operator === "eq")
    ) {
      const values = Array.isArray(filter.value)
        ? filter.value
        : [filter.value];
      options.statuses = productStatuses.filter((status) =>
        values.includes(status),
      );
    }
  }

  return options;
}
