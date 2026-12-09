"use client";

import type { DataGridFeatures } from "@skateshop/ui/lib/data-grid-features";
import type { DataGridCellProps } from "@skateshop/ui/lib/data-grid-types";

import { useIsoLayoutEffect } from "@base-ui/utils/useIsoLayoutEffect";
import { DataGridCell } from "@skateshop/ui/components/data-grid/data-grid-cell";
import { DataGridCellPreview } from "@skateshop/ui/components/data-grid/data-grid-cell-preview";
import {
  NumberCell,
  SelectCell,
  ShortTextCell,
} from "@skateshop/ui/components/data-grid/data-grid-cell-variants";
import { getHasCustomCell } from "@skateshop/ui/lib/data-grid-utils";
import { type Cell, flexRender, type RowData } from "@tanstack/react-table";
import * as React from "react";

interface DataGridDataCellProps<
  TData extends RowData,
> extends DataGridCellProps<TData> {
  isScrolling: boolean;
}

export const DataGridDataCell = React.memo(
  DataGridDataCellImpl,
  (prev, next) => {
    // Only the end of a scroll matters, when previews switch to full cells.
    if (prev.isScrolling && !next.isScrolling) return false;
    if (prev.columnIndex !== next.columnIndex) return false;
    if (prev.isFocused !== next.isFocused) return false;
    if (prev.isEditing !== next.isEditing) return false;
    if (prev.isSelected !== next.isSelected) return false;
    if (prev.isSearchMatch !== next.isSearchMatch) return false;
    if (prev.isActiveSearchMatch !== next.isActiveSearchMatch) return false;
    if (prev.presence?.color !== next.presence?.color) return false;
    if (prev.presence?.name !== next.presence?.name) return false;
    if (prev.readOnly !== next.readOnly) return false;
    if (prev.rowHeight !== next.rowHeight) return false;
    if (prev.width !== next.width) return false;
    if (prev.pinned !== next.pinned) return false;
    if (prev.pinnedOffset !== next.pinnedOffset) return false;
    if (prev.grow !== next.grow) return false;
    if (prev.showStartBorder !== next.showStartBorder) return false;
    if (prev.showEndBorder !== next.showEndBorder) return false;
    if (prev.cell.row.id !== next.cell.row.id) return false;
    if (prev.cell.column.id !== next.cell.column.id) return false;
    if (prev.cell.column.columnDef.cell !== next.cell.column.columnDef.cell) {
      return false;
    }
    if (prev.cell.column.columnDef.meta !== next.cell.column.columnDef.meta) {
      return false;
    }
    const meta = next.cell.column.columnDef.meta;
    // Written cells take their values straight from `updateCells`.
    if (meta?.writeCell) return true;
    if (getHasCustomCell(next.cell.column)) {
      return prev.cell.row.original === next.cell.row.original;
    }
    return prev.cell.getValue() === next.cell.getValue();
  },
) as typeof DataGridDataCellImpl;

function DataGridDataCellImpl<TData extends RowData>({
  isScrolling,
  ...props
}: DataGridDataCellProps<TData>) {
  const { cell } = props;
  const meta = cell.column.columnDef.meta;
  const writeCell = meta?.writeCell;
  const hasCustomCell = getHasCustomCell(cell.column);

  const rowId = cell.row.id;
  const [isPreview, setIsPreview] = React.useState(isScrolling);
  const [prevRowId, setPrevRowId] = React.useState(rowId);
  if (rowId !== prevRowId) {
    setPrevRowId(rowId);
    if (isScrolling && !isPreview) setIsPreview(true);
  }
  if (isPreview && !isScrolling) setIsPreview(false);

  if (writeCell) {
    return <DataGridWrittenCell key={rowId} {...props} writeCell={writeCell} />;
  }

  if (isPreview && !props.isFocused && !props.isEditing && !hasCustomCell) {
    return (
      <DataGridCellPreview
        cell={cell}
        columnIndex={props.columnIndex}
        width={props.width}
        rowHeight={props.rowHeight}
        isSelected={props.isSelected}
        isSearchMatch={props.isSearchMatch}
        isActiveSearchMatch={props.isActiveSearchMatch}
        readOnly={props.readOnly}
        pinned={props.pinned}
        pinnedOffset={props.pinnedOffset}
        grow={props.grow}
        showStartBorder={props.showStartBorder}
        showEndBorder={props.showEndBorder}
      />
    );
  }

  if (hasCustomCell) {
    return (
      <DataGridCell key={rowId} {...props}>
        <DataGridCustomCellContent cell={cell} />
      </DataGridCell>
    );
  }

  const Comp: React.ComponentType<DataGridCellProps<TData>> =
    meta?.variant === "number"
      ? NumberCell
      : meta?.variant === "select"
        ? SelectCell
        : ShortTextCell;

  return <Comp key={rowId} {...props} />;
}

interface DataGridWrittenCellProps<
  TData extends RowData,
> extends DataGridCellProps<TData> {
  writeCell: (element: HTMLElement, value: unknown) => void;
}

function DataGridWrittenCell<TData extends RowData>({
  writeCell,
  ...props
}: DataGridWrittenCellProps<TData>) {
  const { table } = props.cell;
  const rowId = props.cell.row.id;
  const columnId = props.cell.column.id;
  const ref = React.useRef<HTMLDivElement>(null);

  useIsoLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const write = () => {
      const row = table.getRowModel().rowsById[rowId];
      writeCell(element, row?.getValue(columnId));
    };
    write();
    return table.subscribeCell(rowId, columnId, write);
  }, [table, rowId, columnId, writeCell]);

  return <DataGridCell {...props} ref={ref} />;
}

interface DataGridCustomCellContentProps<TData extends RowData> {
  cell: Cell<DataGridFeatures, TData>;
}

const DataGridCustomCellContent = React.memo(
  DataGridCustomCellContentImpl,
) as typeof DataGridCustomCellContentImpl;

function DataGridCustomCellContentImpl<TData extends RowData>({
  cell: cellProp,
}: DataGridCustomCellContentProps<TData>) {
  "use no memo";
  const cell = useUpdatedCell(cellProp);

  return flexRender(cell.column.columnDef.cell, cell.getContext());
}

// Live updates patch rows in place, so the `cell` prop never changes; this
// re-renders on each update and skips the compiler, which would cache on it.
function useUpdatedCell<TData extends RowData>(
  cell: Cell<DataGridFeatures, TData>,
) {
  "use no memo";
  const { table } = cell;
  const rowId = cell.row.id;
  const columnId = cell.column.id;
  const [updateCount, onCellUpdate] = React.useReducer(
    (count: number) => count + 1,
    0,
  );

  React.useEffect(
    () => table.subscribeCell(rowId, columnId, onCellUpdate),
    [table, rowId, columnId],
  );

  if (updateCount === 0) return cell;

  return (
    table.getRowModel().rowsById[rowId]?.getAllCellsByColumnId()[columnId] ??
    cell
  );
}
