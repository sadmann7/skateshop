"use client";

import type { listStoreCustomers } from "@skateshop/db/customers";
import type { DataTableFeatures } from "@skateshop/ui/lib/data-table-features";

import { DataTable } from "@skateshop/ui/components/data-table/data-table";
import { DataTableColumnHeader } from "@skateshop/ui/components/data-table/data-table-column-header";
import { DataTableToolbar } from "@skateshop/ui/components/data-table/data-table-toolbar";
import { useDataTable } from "@skateshop/ui/hooks/use-data-table";
import { createColumnHelper, type HeaderContext } from "@tanstack/react-table";
import Link from "next/link";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import * as React from "react";

import { useTimeZoneCookie } from "@/hooks/use-time-zone-cookie";
import { formatPrice } from "@/lib/format";

import { denseTableClassName } from "../dense-table";
import { ExportMenu } from "../export-menu";
import { OrderDate } from "../orders/order-date";
import { customersTableConfig } from "./customers-table-config";

type CustomersResult = Awaited<ReturnType<typeof listStoreCustomers>>;
type CustomerRow = CustomersResult["customers"][number];

const columnHelper = createColumnHelper<DataTableFeatures, CustomerRow>();
const countryNames = new Intl.DisplayNames(["en"], { type: "region" });

function getCountryName(code: string) {
  return countryNames.of(code) ?? code;
}

function ColumnHeader<TValue>({
  column,
}: HeaderContext<DataTableFeatures, CustomerRow, TValue>) {
  return <DataTableColumnHeader column={column} />;
}

interface CustomersTableProps {
  slug: string;
  currency: string;
  result: CustomersResult;
  timeZone: string;
}

export function CustomersTable(props: CustomersTableProps) {
  return (
    <NuqsAdapter>
      <CustomersTableContent {...props} />
    </NuqsAdapter>
  );
}

function CustomersTableContent({
  slug,
  currency,
  result,
  timeZone,
}: CustomersTableProps) {
  const [now] = React.useState(() => new Date());
  useTimeZoneCookie(timeZone, "lastOrder");
  const { countries } = result;

  const columns = React.useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor((row) => row.name ?? row.email, {
          id: "customer",
          header: ColumnHeader,
          cell: ({ row }) => (
            <Link
              href={`/dashboard/${slug}/customers/${row.original.id}`}
              className="flex min-w-0 items-baseline gap-2 after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset"
            >
              {row.original.name ? (
                <bdi className="max-w-2/3 min-w-0 shrink-0 truncate font-medium text-foreground">
                  {row.original.name}
                </bdi>
              ) : null}
              <span
                className={
                  row.original.name
                    ? "min-w-0 truncate text-muted-foreground"
                    : "min-w-0 truncate font-medium text-foreground"
                }
              >
                {row.original.email}
              </span>
            </Link>
          ),
          size: 300,
          meta: { label: "Customer" },
          enableHiding: false,
        }),
        columnHelper.accessor("country", {
          header: ColumnHeader,
          cell: ({ cell }) => {
            const code = cell.getValue();
            return code ? (
              <span className="block truncate">{getCountryName(code)}</span>
            ) : (
              <span className="text-muted-foreground">—</span>
            );
          },
          size: 140,
          meta: {
            label: "Country",
            options: countries.map((entry) => ({
              label: getCountryName(entry.country),
              value: entry.country,
              count: entry.count,
            })),
          },
        }),
        columnHelper.accessor("orderCount", {
          id: "orders",
          header: ColumnHeader,
          cell: ({ cell }) => (
            <span className="font-mono text-[0.8125rem] tabular-nums">
              {cell.getValue()}
            </span>
          ),
          size: 90,
          meta: { label: "Orders" },
        }),
        columnHelper.accessor("totalSpent", {
          id: "spent",
          header: ColumnHeader,
          cell: ({ cell }) => (
            <span className="font-mono text-[0.8125rem] tabular-nums">
              {formatPrice(cell.getValue(), currency, "en")}
            </span>
          ),
          size: 120,
          meta: { label: "Spent" },
        }),
        columnHelper.accessor("lastOrderAt", {
          id: "lastOrder",
          header: ColumnHeader,
          cell: ({ cell }) => (
            <span className="text-muted-foreground">
              <OrderDate date={cell.getValue()} now={now} />
            </span>
          ),
          size: 150,
          meta: { label: "Last order" },
        }),
      ]),
    [slug, currency, countries, now],
  );

  const { table } = useDataTable({
    config: customersTableConfig,
    data: result.customers,
    columns,
    pageCount: result.pageCount,
    getRowId: (row) => row.id,
    enableRowSelection: false,
    shallow: false,
  });

  return (
    <DataTable
      aria-label="Customers"
      table={table}
      className={denseTableClassName}
    >
      <DataTableToolbar
        table={table}
        globalFilterPlaceholder="Search name or email..."
      >
        <ExportMenu
          href={`/dashboard/${slug}/customers/export`}
          config={customersTableConfig}
          options={[{ label: "Customers" }]}
        />
      </DataTableToolbar>
    </DataTable>
  );
}
