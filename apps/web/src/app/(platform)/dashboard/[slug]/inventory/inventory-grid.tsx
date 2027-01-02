"use client";

import type { DataGridFeatures } from "@skateshop/ui/lib/data-grid-features";
import type {
  ColumnSelectOption,
  DataGridColumnMeta,
} from "@skateshop/ui/lib/data-grid-types";

import { Button } from "@skateshop/ui/components/button";
import { DataGrid } from "@skateshop/ui/components/data-grid/data-grid";
import { DataTableFacetedFilter } from "@skateshop/ui/components/data-table/data-table-faceted-filter";
import { toast, Toaster } from "@skateshop/ui/components/toast";
import { useDataGrid } from "@skateshop/ui/hooks/use-data-grid";
import { useShortcut, useShortcutHint } from "@skateshop/ui/hooks/use-shortcut";
import { cn } from "@skateshop/ui/lib/utils";
import { createColumnHelper, type FilterFn } from "@tanstack/react-table";
import {
  CircleAlertIcon,
  CircleCheckIcon,
  CircleDotIcon,
  TriangleAlertIcon,
  XIcon,
} from "lucide-react";
import Link from "next/link";
import { useId, useRef, useState } from "react";
import { flushSync } from "react-dom";

import { VariantName } from "@/components/variant-name";
import { useLeaveGuard } from "@/hooks/use-leave-guard";
import {
  applyInventoryEdits,
  applyInventoryResults,
  getInventoryChanges,
  getIsRowEdited,
  getIsRowShown,
  getProductStatus,
  getRowMatchesFilters,
  getRowSaveState,
  getRowSaveStateText,
  type InventoryRow,
  parseGridPrice,
  parseGridStock,
  productStatusOptions,
  stockFilterOptions,
  untouchSettledRows,
} from "@/lib/inventory-grid";
import { getNameDirection } from "@/lib/locales";

import { saveInventoryAction } from "./actions";

interface InventoryGridProps {
  slug: string;
  currency: string;
  initialRows: InventoryRow[];
  collections: { id: string; name: string }[];
}

const rowSize = 36;
const maxGridHeight = 600;

const columnHelper = createColumnHelper<DataGridFeatures, InventoryRow>();

const filterRow: FilterFn<DataGridFeatures, InventoryRow> = (
  row,
  columnId,
  value,
) => getIsRowShown(row.original, [{ id: columnId, value }]);

function getColumns(slug: string, currency: string) {
  return columnHelper.columns([
    columnHelper.accessor("productName", {
      id: "product",
      header: "Product",
      size: 180,
      enableCellEditing: false,
      filterFn: filterRow,
      cell: ({ row }) => (
        <Link
          href={`/dashboard/${slug}/products/${row.original.productId}`}
          tabIndex={-1}
          dir="auto"
          data-slot="data-grid-cell-content"
          className="underline-offset-2 hover:text-foreground hover:underline"
          onClick={(event) => event.stopPropagation()}
        >
          {row.original.productName}
        </Link>
      ),
    }),
    columnHelper.accessor("name", {
      id: "variant",
      header: "Variant",
      size: 120,
      enableCellEditing: false,
      cell: ({ row }) => (
        <div
          dir={getNameDirection(row.original.name)}
          data-slot="data-grid-cell-content"
        >
          <VariantName name={row.original.name} />
        </div>
      ),
    }),
    columnHelper.accessor("sku", {
      id: "sku",
      header: "SKU",
      size: 150,
      meta: { variant: "text", icon: null },
    }),
    columnHelper.accessor("price", {
      id: "price",
      header: "Price",
      size: 110,
      meta: {
        variant: "number",
        icon: null,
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
      filterFn: filterRow,
      meta: {
        variant: "number",
        icon: null,
        min: 0,
        step: 1,
        parseValue: parseGridStock,
      } satisfies DataGridColumnMeta,
    }),
    columnHelper.accessor("status", {
      id: "status",
      header: "Status",
      size: 110,
      filterFn: filterRow,
      meta: {
        variant: "select",
        icon: null,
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
  collections,
}: InventoryGridProps) {
  const hintId = useId();
  const [rows, setRows] = useState(initialRows);
  const [columns] = useState(() => getColumns(slug, currency));
  const [summary, setSummary] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const saveButtonRef = useRef<HTMLButtonElement>(null);
  const saveHint = useShortcutHint("mod+s");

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
  const flaggedRows = rows.filter((row) => row.error ?? row.notice);
  useLeaveGuard(editedCount > 0);
  useShortcut(
    "mod+s",
    () => {
      // Blurring commits a cell that's still being edited before the save reads the rows.
      flushSync(() => {
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
      });
      saveButtonRef.current?.click();
    },
    { when: () => !isSaving, description: "Save inventory" },
  );
  const { columnFilters } = table.state;
  const filtersKey = JSON.stringify(columnFilters);
  const [touchedFiltersKey, setTouchedFiltersKey] = useState(filtersKey);
  if (filtersKey !== touchedFiltersKey) {
    setTouchedFiltersKey(filtersKey);
    setRows(untouchSettledRows);
  }
  const shownCount = table.getRowModel().rows.length;
  const keptCount = rows.filter(
    (row) =>
      getIsRowShown(row, columnFilters) &&
      !getRowMatchesFilters(row, columnFilters),
  ).length;
  const height = Math.min(maxGridHeight, (shownCount + 1) * rowSize + 2);
  const collectionOptions = getOptionCounts(
    rows,
    "product",
    collections.map(({ id, name }) => ({ label: name, value: id })),
  ).filter((option) => option.count > 0);

  function onDiscard() {
    setRows((current) =>
      current.map((row) => ({
        ...row,
        ...row.saved,
        error: null,
        notice: null,
        isSaved: false,
        isTouched: false,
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
      setSummary(getSummary(0, 0, errors.size));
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
    const savedResults = {
      results: response.results,
      statusResults: response.statusResults,
      errors,
    };
    const nextRows = applyInventoryResults(rows, savedResults, currency);
    const variantIds = new Set(changes.map((change) => change.variantId));
    const productIds = new Set(statusChanges.map((change) => change.productId));
    const sentRows = nextRows.filter(
      (row) =>
        variantIds.has(row.id) ||
        productIds.has(row.productId) ||
        errors.has(row.id),
    );
    const changedCount = sentRows.filter(
      (row) => getRowSaveState(row) === "changed",
    ).length;
    const savedCount =
      sentRows.filter((row) => getRowSaveState(row) === "saved").length +
      changedCount;
    const failedCount = sentRows.length - savedCount;
    setRows((current) =>
      applyInventoryResults(current, savedResults, currency),
    );
    const message = getSummary(savedCount, changedCount, failedCount);
    setSummary(message);
    if (failedCount > 0) toast.error(message);
    else if (changedCount > 0) toast.warning(message);
    else toast.success(message);
  }

  return (
    <div className="flex flex-col gap-3">
      <p id={hintId} className="text-sm leading-5 text-muted-foreground">
        Edit SKUs, prices, stock and status in place. Paste a column from a
        spreadsheet to update many at once.
        <span className="sr-only"> Press Enter on a product to open it.</span>
      </p>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <DataTableFacetedFilter
            column={table.getColumn("inventory")}
            title="Stock"
            options={getOptionCounts(rows, "inventory", stockFilterOptions)}
            multiple
          />
          <DataTableFacetedFilter
            column={table.getColumn("status")}
            title="Status"
            options={getOptionCounts(rows, "status", productStatusOptions)}
            multiple
          />
          {collectionOptions.length > 0 && (
            <DataTableFacetedFilter
              column={table.getColumn("product")}
              title="Collection"
              options={collectionOptions}
              multiple
            />
          )}
          {columnFilters.length > 0 && (
            <Button
              aria-label="Reset filters"
              variant="outline"
              onClick={() => table.resetColumnFilters(true)}
            >
              <XIcon />
              Reset
            </Button>
          )}
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:ms-auto sm:w-auto">
          <p
            role="status"
            className="basis-full text-sm leading-5 text-muted-foreground sm:basis-auto"
          >
            {summary ??
              (editedCount > 0
                ? `${editedCount} ${editedCount === 1 ? "variant" : "variants"} edited`
                : "No unsaved changes")}
          </p>
          <Button
            variant="outline"
            disabled={editedCount === 0 || isSaving}
            onClick={onDiscard}
            className="flex-1 sm:flex-none"
          >
            Discard
          </Button>
          <Button
            ref={saveButtonRef}
            disabled={editedCount === 0 || isSaving}
            onClick={onSave}
            aria-keyshortcuts={saveHint.ariaKeyshortcuts}
            className="flex-1 sm:flex-none"
          >
            {isSaving ? "Saving…" : "Save changes"}
            <kbd
              aria-hidden="true"
              className="hidden font-sans text-xs text-primary-foreground/60 md:inline"
            >
              {saveHint.text}
            </kbd>
          </Button>
        </div>
      </div>
      {keptCount > 0 && (
        <p className="text-sm leading-5 text-muted-foreground">
          {keptCount === 1
            ? "1 variant you edited stays in view, though it doesn't match these filters."
            : `${keptCount} variants you edited stay in view, though they don't match these filters.`}
        </p>
      )}
      {flaggedRows.length > 0 && (
        <ul className="flex flex-col gap-1 text-sm leading-5">
          {flaggedRows.map((row) => (
            <li
              key={row.id}
              className={
                row.error
                  ? "text-destructive"
                  : "text-amber-700 dark:text-warning"
              }
            >
              <bdi>{row.productName}</bdi> · <VariantName name={row.name} />:{" "}
              {row.error ?? row.notice}
            </li>
          ))}
        </ul>
      )}
      <DataGrid
        {...dataGridProps}
        table={table}
        height={height}
        stretchColumns
        aria-label="Inventory"
        aria-describedby={hintId}
        className="overflow-hidden rounded-xl border border-border"
      />
      {shownCount === 0 && (
        <p className="py-6 text-center text-sm leading-5 text-muted-foreground">
          No variants match these filters.
        </p>
      )}
      <Toaster />
    </div>
  );
}

function getOptionCounts(
  rows: InventoryRow[],
  columnId: string,
  options: ColumnSelectOption[],
) {
  return options.map((option) => ({
    ...option,
    count: rows.filter((row) =>
      getRowMatchesFilters(row, [{ id: columnId, value: [option.value] }]),
    ).length,
  }));
}

function getSummary(
  savedCount: number,
  changedCount: number,
  failedCount: number,
) {
  const changed =
    changedCount > 0
      ? `, ${changedCount} with stock changed while you edited`
      : "";
  const saved =
    savedCount > 0
      ? `Saved ${savedCount} ${savedCount === 1 ? "variant" : "variants"}${changed}.`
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
  changed: TriangleAlertIcon,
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
        (state === "edited" || state === "changed") &&
          "text-amber-700 dark:text-warning",
        state === "saved" && "text-emerald-700 dark:text-emerald-300",
      )}
    >
      <Icon aria-hidden className="size-4" />
      <span className="sr-only">{text}</span>
    </span>
  );
}
