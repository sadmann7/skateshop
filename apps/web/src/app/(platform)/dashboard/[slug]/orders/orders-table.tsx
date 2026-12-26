"use client";

import type { listStoreOrders } from "@skateshop/db/orders";
import type { DataTableFeatures } from "@skateshop/ui/lib/data-table-features";

import { DataTable } from "@skateshop/ui/components/data-table/data-table";
import { DataTableColumnHeader } from "@skateshop/ui/components/data-table/data-table-column-header";
import { DataTableToolbar } from "@skateshop/ui/components/data-table/data-table-toolbar";
import { useDataTable } from "@skateshop/ui/hooks/use-data-table";
import { cn } from "@skateshop/ui/lib/utils";
import { createColumnHelper, type HeaderContext } from "@tanstack/react-table";
import Link from "next/link";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import * as React from "react";

import { useTimeZoneCookie } from "@/hooks/use-time-zone-cookie";
import { formatPrice } from "@/lib/format";
import { formatOrderNumber, getOrderStatusLabel } from "@/lib/orders";

import { denseTableClassName } from "../dense-table";
import { ExportMenu } from "../export-menu";
import { OrderDate } from "./order-date";
import { SelectPageCheckbox, SelectRowCheckbox } from "./order-select";
import { OrderStatusPill } from "./order-status-pill";
import {
  BulkShipDialog,
  deselectOrders,
  OrdersActionBar,
} from "./orders-action-bar";
import { ordersTableConfig, orderStatuses } from "./orders-table-config";

type OrdersResult = Awaited<ReturnType<typeof listStoreOrders>>;
type OrderRow = OrdersResult["orders"][number];

const columnHelper = createColumnHelper<DataTableFeatures, OrderRow>();

function ColumnHeader<TValue>({
  column,
}: HeaderContext<DataTableFeatures, OrderRow, TValue>) {
  return <DataTableColumnHeader column={column} />;
}

interface OrdersTableProps {
  slug: string;
  result: OrdersResult;
  timeZone: string;
  isStatusFiltered: boolean;
}

export function OrdersTable(props: OrdersTableProps) {
  return (
    <NuqsAdapter>
      <OrdersTableContent {...props} />
    </NuqsAdapter>
  );
}

function OrdersTableContent({
  slug,
  result,
  timeZone,
  isStatusFiltered,
}: OrdersTableProps) {
  const [now] = React.useState(() => new Date());
  useTimeZoneCookie(timeZone);
  const { counts } = result;
  const [notice, setNotice] = React.useState("");
  const [shipping, setShipping] = React.useState<OrderRow[]>([]);
  const [isShipOpen, setIsShipOpen] = React.useState(false);
  const noticeRef = React.useRef<HTMLParagraphElement>(null);

  const columns = React.useMemo(
    () =>
      columnHelper.columns([
        columnHelper.display({
          id: "select",
          header: ({ table }) => (
            <SelectPageCheckbox
              table={table}
              label="Select all paid and shipped orders on this page"
            />
          ),
          cell: ({ row }) =>
            row.getCanSelect() ? (
              <SelectRowCheckbox
                row={row}
                label={`Select order ${formatOrderNumber(row.original.id)}`}
              />
            ) : null,
          size: 36,
          enableSorting: false,
          enableHiding: false,
        }),
        columnHelper.accessor("id", {
          id: "number",
          header: ColumnHeader,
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
          header: ColumnHeader,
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
          header: ColumnHeader,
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
          header: ColumnHeader,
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
          header: ColumnHeader,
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
          header: ColumnHeader,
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
    enableRowSelection: (row) =>
      row.original.status === "paid" || row.original.status === "fulfilled",
    shallow: false,
  });

  return (
    <>
      <DataTable
        aria-label="Orders"
        table={table}
        className={denseTableClassName}
        actionBar={
          <OrdersActionBar
            slug={slug}
            table={table}
            onShip={(orders) => {
              setShipping(orders);
              setIsShipOpen(true);
            }}
          />
        }
      >
        <DataTableToolbar
          table={table}
          globalFilterPlaceholder="Search order or email..."
        >
          <ExportMenu
            href={`/dashboard/${slug}/orders/export`}
            config={ordersTableConfig}
            options={[
              { label: "One row per order" },
              { label: "One row per line item", params: { rows: "items" } },
            ]}
            note={
              isStatusFiltered
                ? "Orders that match your filters, statuses included."
                : "Paid, fulfilled and refunded orders. Filter by status to include others."
            }
          />
        </DataTableToolbar>
        <p
          ref={noticeRef}
          role="status"
          tabIndex={-1}
          className="text-[0.8125rem] text-muted-foreground outline-none empty:hidden"
        >
          {notice}
        </p>
      </DataTable>
      <BulkShipDialog
        slug={slug}
        orders={shipping}
        open={isShipOpen}
        onOpenChange={setIsShipOpen}
        getFinalFocus={() =>
          document.querySelector<HTMLElement>(
            "[data-slot=action-bar] [data-slot=action-bar-item]",
          ) ?? noticeRef.current
        }
        onShipped={(shippedIds) => {
          deselectOrders(table, shippedIds);
          setNotice(
            shippedIds.length === 1
              ? "1 order marked shipped."
              : `${shippedIds.length} orders marked shipped.`,
          );
        }}
      />
    </>
  );
}
