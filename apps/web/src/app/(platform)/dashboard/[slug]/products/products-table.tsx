"use client";

import type { listOwnerProducts } from "@skateshop/db/catalog";
import type { DataTableFeatures } from "@skateshop/ui/lib/data-table-features";

import { Badge } from "@skateshop/ui/components/badge";
import { DataTable } from "@skateshop/ui/components/data-table/data-table";
import { DataTableColumnHeader } from "@skateshop/ui/components/data-table/data-table-column-header";
import { DataTableToolbar } from "@skateshop/ui/components/data-table/data-table-toolbar";
import { useDataTable } from "@skateshop/ui/hooks/use-data-table";
import { cn } from "@skateshop/ui/lib/utils";
import { createColumnHelper } from "@tanstack/react-table";
import Link from "next/link";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import * as React from "react";

import { formatPrice } from "@/lib/format";

import { OrderDate } from "../orders/order-date";
import {
  productsTableConfig,
  type ProductStatus,
  productStatuses,
} from "./products-table-config";

type ProductsResult = Awaited<ReturnType<typeof listOwnerProducts>>;
type ProductRow = ProductsResult["products"][number];

const statusLabels: Record<ProductStatus, string> = {
  active: "Active",
  draft: "Draft",
  archived: "Archived",
};

const columnHelper = createColumnHelper<DataTableFeatures, ProductRow>();

interface ProductsTableProps {
  slug: string;
  currency: string;
  result: ProductsResult;
}

export function ProductsTable(props: ProductsTableProps) {
  return (
    <NuqsAdapter>
      <ProductsTableContent {...props} />
    </NuqsAdapter>
  );
}

function ProductsTableContent({ slug, currency, result }: ProductsTableProps) {
  const [now] = React.useState(() => new Date());
  const { statusCounts } = result;

  const columns = React.useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor("name", {
          header: ({ column }) => <DataTableColumnHeader column={column} />,
          cell: ({ row }) => (
            <Link
              href={`/dashboard/${slug}/products/${row.original.id}`}
              className="block truncate font-medium text-foreground after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset"
            >
              {row.original.name ?? "Untitled product"}
            </Link>
          ),
          size: 280,
          meta: { label: "Product", placeholder: "Search products..." },
          enableHiding: false,
        }),
        columnHelper.accessor("status", {
          header: ({ column }) => <DataTableColumnHeader column={column} />,
          cell: ({ cell }) => (
            <Badge
              variant={cell.getValue() === "active" ? "secondary" : "outline"}
            >
              {statusLabels[cell.getValue()]}
            </Badge>
          ),
          size: 120,
          meta: {
            label: "Status",
            options: productStatuses.map((status) => ({
              label: statusLabels[status],
              value: status,
              count: statusCounts[status],
            })),
          },
        }),
        columnHelper.accessor("minPrice", {
          id: "price",
          header: ({ column }) => <DataTableColumnHeader column={column} />,
          cell: ({ row }) => (
            <span className="tabular-nums">
              {formatPriceRange(
                row.original.minPrice,
                row.original.maxPrice,
                currency,
              )}
            </span>
          ),
          size: 160,
          meta: { label: "Price" },
        }),
        columnHelper.accessor("inventory", {
          header: ({ column }) => <DataTableColumnHeader column={column} />,
          cell: ({ cell }) => (
            <span
              className={cn(
                "tabular-nums",
                cell.getValue() === 0 && "text-destructive",
              )}
            >
              {cell.getValue()}
            </span>
          ),
          size: 100,
          meta: { label: "Stock" },
        }),
        columnHelper.accessor("updatedAt", {
          header: ({ column }) => <DataTableColumnHeader column={column} />,
          cell: ({ cell }) => (
            <span className="text-muted-foreground">
              <OrderDate date={cell.getValue()} now={now} />
            </span>
          ),
          size: 160,
          meta: { label: "Updated" },
        }),
      ]),
    [slug, currency, statusCounts, now],
  );

  const { table } = useDataTable({
    config: productsTableConfig,
    data: result.products,
    columns,
    pageCount: result.pageCount,
    getRowId: (row) => row.id,
    enableRowSelection: false,
    shallow: false,
  });

  return (
    <DataTable aria-label="Products" table={table}>
      <DataTableToolbar table={table} />
    </DataTable>
  );
}

function formatPriceRange(
  min: number | null,
  max: number | null,
  currency: string,
) {
  if (min === null || max === null) return "No variants";
  const low = formatPrice(min, currency, "en");
  return min === max ? low : `${low} – ${formatPrice(max, currency, "en")}`;
}
