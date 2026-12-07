"use client";

import type { listStoreOrders } from "@skateshop/db/orders";
import type { DataTableFeatures } from "@skateshop/ui/lib/data-table-features";

import { DataTable } from "@skateshop/ui/components/data-table/data-table";
import { DataTableColumnHeader } from "@skateshop/ui/components/data-table/data-table-column-header";
import { DataTableToolbar } from "@skateshop/ui/components/data-table/data-table-toolbar";
import { useDataTable } from "@skateshop/ui/hooks/use-data-table";
import { cn } from "@skateshop/ui/lib/utils";
import { createColumnHelper } from "@tanstack/react-table";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import * as React from "react";

import { formatPrice } from "@/lib/format";
import { formatOrderNumber, getOrderStatusLabel } from "@/lib/orders";
import { timeZoneCookie } from "@/lib/time-zone";

import { OrderDate } from "./order-date";
import { OrderStatusPill } from "./order-status-pill";
import { ordersTableConfig, orderStatuses } from "./orders-table-config";

type OrdersResult = Awaited<ReturnType<typeof listStoreOrders>>;
type OrderRow = OrdersResult["orders"][number];

const columnHelper = createColumnHelper<DataTableFeatures, OrderRow>();

interface OrdersTableProps {
  slug: string;
  result: OrdersResult;
  timeZone: string;
}

export function OrdersTable(props: OrdersTableProps) {
  return (
    <NuqsAdapter>
      <OrdersTableContent {...props} />
    </NuqsAdapter>
  );
}

function OrdersTableContent({ slug, result, timeZone }: OrdersTableProps) {
  const [now] = React.useState(() => new Date());
  const router = useRouter();

  React.useEffect(() => {
    const browserTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (browserTimeZone === timeZone) return;
    document.cookie = `${timeZoneCookie}=${encodeURIComponent(browserTimeZone)}; path=/dashboard; max-age=31536000; samesite=lax`;
    if (new URLSearchParams(window.location.search).has("date")) {
      router.refresh();
    }
  }, [router, timeZone]);
  const { counts } = result;

  const columns = React.useMemo(
    () =>
      columnHelper.columns([
        columnHelper.accessor("id", {
          id: "number",
          header: ({ column }) => <DataTableColumnHeader column={column} />,
          cell: ({ row }) => (
            <Link
              href={`/dashboard/${slug}/orders/${row.original.id}`}
              className={cn(
                "font-mono text-[0.8125rem] font-medium after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-3 focus-visible:after:ring-ring/50 focus-visible:after:ring-inset",
                row.original.status === "canceled"
                  ? "text-muted-foreground"
                  : "text-foreground",
              )}
            >
              {formatOrderNumber(row.original.id)}
            </Link>
          ),
          size: 120,
          meta: { label: "Order" },
          enableHiding: false,
        }),
        columnHelper.accessor("status", {
          header: ({ column }) => <DataTableColumnHeader column={column} />,
          cell: ({ cell }) => <OrderStatusPill status={cell.getValue()} />,
          size: 120,
          meta: {
            label: "Status",
            options: orderStatuses.map((status) => ({
              label: getOrderStatusLabel(status),
              value: status,
              count: counts[status],
            })),
          },
        }),
        columnHelper.accessor("total", {
          header: ({ column }) => <DataTableColumnHeader column={column} />,
          cell: ({ row }) => (
            <span className="font-mono text-[0.8125rem] tabular-nums">
              {formatPrice(row.original.total, row.original.currency, "en")}
            </span>
          ),
          size: 110,
          meta: { label: "Total" },
        }),

        columnHelper.accessor((row) => row.paidAt ?? row.createdAt, {
          id: "date",
          header: ({ column }) => <DataTableColumnHeader column={column} />,
          cell: ({ cell }) => (
            <span className="text-muted-foreground">
              <OrderDate date={cell.getValue()} now={now} />
            </span>
          ),
          size: 150,
          meta: { label: "Date" },
        }),
        columnHelper.accessor("email", {
          id: "buyer",
          header: ({ column }) => <DataTableColumnHeader column={column} />,
          cell: ({ cell }) => (
            <span
              className={cn(
                "block truncate",
                !cell.getValue() && "text-muted-foreground",
              )}
            >
              {cell.getValue() ?? "No email"}
            </span>
          ),
          size: 240,
          meta: { label: "Buyer" },
        }),
        columnHelper.accessor("itemCount", {
          id: "items",
          header: ({ column }) => <DataTableColumnHeader column={column} />,
          cell: ({ cell }) =>
            cell.getValue() === 1 ? "1 item" : `${cell.getValue()} items`,
          size: 100,
          meta: { label: "Items" },
        }),
      ]),
    [slug, counts, now],
  );

  const { table } = useDataTable({
    config: ordersTableConfig,
    data: result.orders,
    columns,
    pageCount: result.pageCount,
    getRowId: (row) => row.id,
    enableRowSelection: false,
    shallow: false,
  });

  return (
    <DataTable aria-label="Orders" table={table}>
      <DataTableToolbar
        table={table}
        globalFilterPlaceholder="Search order or email..."
      />
    </DataTable>
  );
}
