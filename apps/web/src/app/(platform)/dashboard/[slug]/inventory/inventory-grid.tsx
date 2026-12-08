"use client";

import type { DataGridFeatures } from "@skateshop/ui/lib/data-grid-features";
import type { DataGridColumnMeta } from "@skateshop/ui/lib/data-grid-types";

import { Button } from "@skateshop/ui/components/button";
import { DataGrid } from "@skateshop/ui/components/data-grid/data-grid";
import { toast, Toaster } from "@skateshop/ui/components/toast";
import { useDataGrid } from "@skateshop/ui/hooks/use-data-grid";
import { cn } from "@skateshop/ui/lib/utils";
import { createColumnHelper } from "@tanstack/react-table";
import { useState } from "react";

import { useLeaveGuard } from "@/hooks/use-leave-guard";
import {
  applyInventoryResults,
  getInventoryChanges,
  getIsRowEdited,
  getRowStatus,
  getRowStatusText,
  type InventoryRow,
  parseGridPrice,
  parseGridStock,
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
      size: 160,
      enableCellEditing: false,
    }),
    columnHelper.accessor("name", {
      id: "variant",
      header: "Variant",
      size: 110,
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
      size: 110,
      meta: {
        variant: "number",
        min: 0,
        step: 1,
        parseValue: parseGridStock,
      } satisfies DataGridColumnMeta,
    }),
    columnHelper.accessor(getRowStatusText, {
      id: "status",
      header: "Status",
      size: 260,
      enableCellEditing: false,
      cell: ({ row }) => <InventoryStatus row={row.original} />,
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
      const changedIds = new Set(details.changes.map((change) => change.rowId));
      setSummary(null);
      setRows(
        nextRows.map((row) =>
          changedIds.has(row.id)
            ? { ...row, error: null, isSaved: false }
            : row,
        ),
      );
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
    const { changes, errors } = getInventoryChanges(rows, currency);
    if (changes.length === 0) {
      setRows((current) =>
        applyInventoryResults(current, [], errors, currency),
      );
      setSummary(getSummary(0, errors.size));
      return;
    }

    setIsSaving(true);
    const response = await saveInventoryAction(slug, changes)
      .catch(() => ({
        error: "Couldn't save the changes. Try again.",
      }))
      .finally(() => setIsSaving(false));
    if (response.error !== undefined) {
      toast.error(response.error);
      return;
    }
    const savedCount = response.results.filter(
      (result) => !result.error,
    ).length;
    const failedCount = errors.size + response.results.length - savedCount;
    setRows((current) =>
      applyInventoryResults(current, response.results, errors, currency),
    );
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

function InventoryStatus({ row }: { row: InventoryRow }) {
  const status = getRowStatus(row);
  if (status === "unchanged") return null;

  return (
    <span
      title={row.error ?? undefined}
      className={cn(
        "block truncate text-sm",
        status === "error" && "text-destructive",
        status === "edited" && "text-amber-800 dark:text-warning",
        status === "saved" && "text-emerald-800 dark:text-emerald-300",
      )}
    >
      {getRowStatusText(row)}
    </span>
  );
}
