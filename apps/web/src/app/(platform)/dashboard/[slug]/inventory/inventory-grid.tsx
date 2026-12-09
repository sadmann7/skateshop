"use client";

import type { DataGridFeatures } from "@skateshop/ui/lib/data-grid-features";
import type { DataGridColumnMeta } from "@skateshop/ui/lib/data-grid-types";

import { Button } from "@skateshop/ui/components/button";
import { DataGrid } from "@skateshop/ui/components/data-grid/data-grid";
import { toast, Toaster } from "@skateshop/ui/components/toast";
import { useDataGrid } from "@skateshop/ui/hooks/use-data-grid";
import { cn } from "@skateshop/ui/lib/utils";
import { createColumnHelper } from "@tanstack/react-table";
import { CircleAlertIcon, CircleCheckIcon, CircleDotIcon } from "lucide-react";
import { useState } from "react";

import { useLeaveGuard } from "@/hooks/use-leave-guard";
import {
  applyInventoryEdits,
  applyInventoryResults,
  getInventoryChanges,
  getIsRowEdited,
  getProductStatus,
  getRowSaveState,
  getRowSaveStateText,
  type InventoryRow,
  parseGridPrice,
  parseGridStock,
  productStatusOptions,
} from "@/lib/inventory-grid";

import { saveInventoryAction } from "./actions";

interface InventoryGridProps {
  slug: string;
  currency: string;
  initialRows: InventoryRow[];
}

const rowSize = 36;
const maxGridHeight = 600;

const columnHelper = createColumnHelper<DataGridFeatures, InventoryRow>();

function getColumns(currency: string) {
  return columnHelper.columns([
    columnHelper.accessor("productName", {
      id: "product",
      header: "Product",
      size: 180,
      enableCellEditing: false,
    }),
    columnHelper.accessor("name", {
      id: "variant",
      header: "Variant",
      size: 120,
      enableCellEditing: false,
    }),
    columnHelper.accessor("sku", {
      id: "sku",
      header: "SKU",
      size: 150,
      meta: { variant: "text" },
    }),
    columnHelper.accessor("price", {
      id: "price",
      header: "Price",
      size: 110,
      meta: {
        variant: "number",
        min: 0,
        step: 0.01,
        format: { style: "currency", currency: currency.toUpperCase() },
        parseValue: (text) => parseGridPrice(text, currency),
      } satisfies DataGridColumnMeta,
    }),
    columnHelper.accessor("inventory", {
      id: "inventory",
      header: "Stock",
      size: 100,
      meta: {
        variant: "number",
        min: 0,
        step: 1,
        parseValue: parseGridStock,
      } satisfies DataGridColumnMeta,
    }),
    columnHelper.accessor("status", {
      id: "status",
      header: "Status",
      size: 110,
      meta: {
        variant: "select",
        options: productStatusOptions,
        parseValue: (text) =>
          getProductStatus(text.trim().toLowerCase()) ?? undefined,
      } satisfies DataGridColumnMeta,
    }),
    columnHelper.accessor(getRowSaveStateText, {
      id: "changes",
      header: () => <span className="sr-only">Changes</span>,
      size: 44,
      minSize: 44,
      enableCellEditing: false,
      enableSorting: false,
      enableResizing: false,
      enableHiding: false,
      cell: ({ row }) => <InventorySaveState row={row.original} />,
    }),
  ]);
}

export function InventoryGrid({
  slug,
  currency,
  initialRows,
}: InventoryGridProps) {
  const [rows, setRows] = useState(initialRows);
  const [columns] = useState(() => getColumns(currency));
  const [summary, setSummary] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const { table, ...dataGridProps } = useDataGrid({
    data: rows,
    columns,
    getRowId: (row) => row.id,
    initialState: { columnPinning: { start: ["product"], end: [] } },
    readOnly: isSaving,
    enableSearch: true,
    enablePaste: true,
    onDataChange: (nextRows, details) => {
      setSummary(null);
      setRows(applyInventoryEdits(nextRows, details.changes));
    },
  });

  const editedCount = rows.filter(getIsRowEdited).length;
  useLeaveGuard(editedCount > 0);
  const height = Math.min(maxGridHeight, (rows.length + 1) * rowSize + 2);

  function onDiscard() {
    setRows((current) =>
      current.map((row) => ({
        ...row,
        ...row.saved,
        error: null,
        isSaved: false,
      })),
    );
    setSummary(null);
  }

  async function onSave() {
    const { changes, statusChanges, errors } = getInventoryChanges(
      rows,
      currency,
    );
    if (changes.length === 0 && statusChanges.length === 0) {
      setRows((current) =>
        applyInventoryResults(
          current,
          { results: [], statusResults: [], errors },
          currency,
        ),
      );
      setSummary(getSummary(0, errors.size));
      return;
    }

    setIsSaving(true);
    const response = await saveInventoryAction(slug, {
      variants: changes,
      products: statusChanges,
    })
      .catch(() => ({
        error: "Couldn't save the changes. Try again.",
      }))
      .finally(() => setIsSaving(false));
    if (response.error !== undefined) {
      toast.error(response.error);
      return;
    }
    const nextRows = applyInventoryResults(
      rows,
      {
        results: response.results,
        statusResults: response.statusResults,
        errors,
      },
      currency,
    );
    const variantIds = new Set(changes.map((change) => change.variantId));
    const productIds = new Set(statusChanges.map((change) => change.productId));
    const sentRows = nextRows.filter(
      (row) =>
        variantIds.has(row.id) ||
        productIds.has(row.productId) ||
        errors.has(row.id),
    );
    const savedCount = sentRows.filter(
      (row) => getRowSaveState(row) === "saved",
    ).length;
    const failedCount = sentRows.length - savedCount;
    setRows(nextRows);
    const message = getSummary(savedCount, failedCount);
    setSummary(message);
    if (failedCount > 0) toast.error(message);
    else toast.success(message);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p role="status" className="text-sm leading-5 text-muted-foreground">
          {summary ??
            (editedCount > 0
              ? `${editedCount} ${editedCount === 1 ? "variant" : "variants"} edited`
              : "Edit cells, or paste a column from a spreadsheet.")}
        </p>
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            disabled={editedCount === 0 || isSaving}
            onClick={onDiscard}
          >
            Discard
          </Button>
          <Button
            size="sm"
            disabled={editedCount === 0 || isSaving}
            onClick={onSave}
          >
            {isSaving ? "Saving…" : "Save changes"}
          </Button>
        </div>
      </div>
      <DataGrid
        {...dataGridProps}
        table={table}
        height={height}
        stretchColumns
        aria-label="Inventory"
        className="overflow-hidden rounded-xl border border-border"
      />
      <Toaster />
    </div>
  );
}

function getSummary(savedCount: number, failedCount: number) {
  const saved =
    savedCount > 0
      ? `Saved ${savedCount} ${savedCount === 1 ? "variant" : "variants"}.`
      : "";
  const failed =
    failedCount > 0
      ? `${failedCount} ${failedCount === 1 ? "variant needs" : "variants need"} attention.`
      : "";
  return [saved, failed].filter(Boolean).join(" ");
}

const saveStateIcons = {
  edited: CircleDotIcon,
  saved: CircleCheckIcon,
  error: CircleAlertIcon,
};

function InventorySaveState({ row }: { row: InventoryRow }) {
  const state = getRowSaveState(row);
  if (state === "unchanged") return null;
  const Icon = saveStateIcons[state];
  const text = getRowSaveStateText(row);

  return (
    <span
      title={text}
      className={cn(
        "flex h-5 items-center justify-center",
        state === "error" && "text-destructive",
        state === "edited" && "text-amber-700 dark:text-warning",
        state === "saved" && "text-emerald-700 dark:text-emerald-300",
      )}
    >
      <Icon aria-hidden className="size-4" />
      <span className="sr-only">{text}</span>
    </span>
  );
}
