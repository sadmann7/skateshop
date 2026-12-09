"use client";

import type { listStoreOrders } from "@skateshop/db/orders";
import type { DataTableFeatures } from "@skateshop/ui/lib/data-table-features";

import {
  ActionBar,
  ActionBarClose,
  ActionBarItem,
  ActionBarLink,
  ActionBarSelection,
  ActionBarSeparator,
} from "@skateshop/ui/components/action-bar";
import { Button } from "@skateshop/ui/components/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@skateshop/ui/components/dialog";
import { Input } from "@skateshop/ui/components/input";
import { getVisibleSelectedRows } from "@skateshop/ui/lib/data-table-utils";
import { Subscribe, type Table } from "@tanstack/react-table";
import { PrinterIcon, TruckIcon } from "lucide-react";
import * as React from "react";

import { formatOrderNumber } from "@/lib/orders";

import { bulkMarkShippedAction } from "./shipping-actions";

type OrderRow = Awaited<ReturnType<typeof listStoreOrders>>["orders"][number];

type OrdersTable = Table<DataTableFeatures, OrderRow>;

function getTableFocusTarget() {
  return (
    document.querySelector<HTMLElement>("[data-select-page]:not(:disabled)") ??
    document.querySelector<HTMLElement>("[data-slot=data-table] tbody a")
  );
}

export function deselectOrders(table: OrdersTable, ids: string[]) {
  const isClosing = getVisibleSelectedRows(table).every((row) =>
    ids.includes(row.id),
  );
  table.setRowSelection((previous) => {
    const next = { ...previous };
    for (const id of ids) delete next[id];
    return next;
  });
  // The bar unmounts with the last selection, so focus moves back into the table instead of falling to the body.
  if (isClosing) {
    requestAnimationFrame(() => {
      if (document.activeElement === document.body) {
        getTableFocusTarget()?.focus();
      }
    });
  }
}

interface OrdersActionBarProps {
  slug: string;
  table: OrdersTable;
  onShip: (orders: OrderRow[]) => void;
}

export function OrdersActionBar(props: OrdersActionBarProps) {
  return (
    <Subscribe
      source={props.table.store}
      selector={(state) => state.rowSelection}
    >
      {() => <OrdersActionBarContent {...props} />}
    </Subscribe>
  );
}

function OrdersActionBarContent({ slug, table, onShip }: OrdersActionBarProps) {
  const selected = getVisibleSelectedRows(table).map((row) => row.original);
  const unshipped = selected.filter((order) => order.status === "paid");
  const clear = () =>
    deselectOrders(
      table,
      selected.map((order) => order.id),
    );

  return (
    <ActionBar aria-label="Selected orders" onEscapeKeyDown={clear}>
      <ActionBarSelection>
        {selected.length === 1 ? "1 order" : `${selected.length} orders`}{" "}
        <span className="font-normal text-muted-foreground">selected</span>
      </ActionBarSelection>
      <ActionBarSeparator />
      <ActionBarItem
        disabled={unshipped.length === 0}
        onClick={() => onShip(unshipped)}
      >
        <TruckIcon aria-hidden="true" />
        <span className="max-sm:sr-only">Mark shipped</span>
      </ActionBarItem>
      <ActionBarLink
        href={`/packing-slips/${slug}?orders=${selected.map((order) => order.id).join(",")}`}
      >
        <PrinterIcon aria-hidden="true" />
        <span className="max-sm:sr-only">Packing slips</span>
      </ActionBarLink>
      <ActionBarSeparator />
      <ActionBarClose onClick={clear} />
    </ActionBar>
  );
}

interface BulkShipDialogProps {
  slug: string;
  orders: OrderRow[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onShipped: (shippedIds: string[]) => void;
  getFinalFocus: () => HTMLElement | null;
}

export function BulkShipDialog({
  slug,
  orders,
  open,
  onOpenChange,
  onShipped,
  getFinalFocus,
}: BulkShipDialogProps) {
  const [tracking, setTracking] = React.useState<Record<string, string>>({});
  const [error, setError] = React.useState<string | null>(null);
  const [isPending, startTransition] = React.useTransition();
  const id = React.useId();
  const count = orders.length === 1 ? "1 order" : `${orders.length} orders`;

  function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isPending || orders.length === 0) return;
    setError(null);
    startTransition(async () => {
      const result = await bulkMarkShippedAction(
        slug,
        orders.map((order) => ({
          orderId: order.id,
          trackingNumber: tracking[order.id]?.trim() ?? "",
        })),
      );
      if (result.error) {
        setError(result.error);
        return;
      }
      const shippedIds = result.shippedIds ?? [];
      const skipped = result.skippedIds?.length ?? 0;
      if (skipped > 0) {
        setError(
          skipped === 1
            ? "1 order wasn't paid and unshipped anymore, so it was left as it is."
            : `${skipped} orders weren't paid and unshipped anymore, so they were left as they are.`,
        );
      }
      onShipped(shippedIds);
      if (skipped === 0) {
        onOpenChange(false);
        setTracking({});
      }
    });
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (isPending) return;
        onOpenChange(next);
        if (next) setError(null);
      }}
      dismissible={!isPending}
    >
      <DialogBackdrop />
      <DialogContent
        initialFocus="content"
        finalFocus={getFinalFocus}
        className="fixed inset-0 m-auto flex h-fit max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg flex-col rounded-xl bg-popover text-foreground shadow-edge-popover"
      >
        <form onSubmit={onSubmit} className="flex min-h-0 flex-col">
          <div className="flex flex-col gap-1.5 px-6 pt-6">
            <DialogTitle className="text-base leading-6 font-medium">
              Mark {count} shipped
            </DialogTitle>
            <DialogDescription className="text-sm leading-5 text-muted-foreground">
              Each buyer gets a shipping email, with the tracking number when
              you add one.
            </DialogDescription>
          </div>
          <ul
            aria-label="Orders to ship"
            className="flex min-h-0 flex-col overflow-y-auto px-6 py-4"
          >
            {orders.map((order) => (
              <li
                key={order.id}
                className="flex flex-col gap-1.5 border-t border-border py-2.5 first:border-t-0 sm:flex-row sm:items-center sm:gap-3"
              >
                <div className="flex min-w-0 flex-1 flex-col">
                  <span className="font-mono text-[0.8125rem] leading-4.5 font-medium text-foreground">
                    {formatOrderNumber(order.id)}
                  </span>
                  <span className="truncate text-xs leading-4 text-muted-foreground">
                    {order.shippingName ? (
                      <bdi>{order.shippingName}</bdi>
                    ) : (
                      (order.email ?? "No email")
                    )}
                  </span>
                </div>
                <label htmlFor={`${id}-${order.id}`} className="sr-only">
                  Tracking number for {formatOrderNumber(order.id)}
                </label>
                <Input
                  id={`${id}-${order.id}`}
                  maxLength={100}
                  autoComplete="off"
                  spellCheck={false}
                  dir="ltr"
                  placeholder="1Z999AA10123456784"
                  value={tracking[order.id] ?? ""}
                  onChange={(event) => {
                    const value = event.target.value;
                    setTracking((previous) => ({
                      ...previous,
                      [order.id]: value,
                    }));
                  }}
                  className="h-8 font-mono text-base sm:w-56 md:text-[0.8125rem]"
                />
              </li>
            ))}
          </ul>
          {error ? (
            <p role="alert" className="px-6 pb-3 text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <div className="flex justify-end gap-2 border-t border-border px-6 py-4">
            <DialogClose
              render={<Button type="button" variant="outline" />}
              disabled={isPending}
            >
              {error && !isPending ? "Close" : "Cancel"}
            </DialogClose>
            <Button
              type="submit"
              aria-disabled={isPending || orders.length === 0 || undefined}
              className="aria-disabled:opacity-60"
            >
              {isPending ? "Marking shipped…" : `Mark ${count} shipped`}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
