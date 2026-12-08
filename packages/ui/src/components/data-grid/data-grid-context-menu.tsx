"use client";

import type { DataGridFeatures } from "@skateshop/ui/lib/data-grid-features";
import type { ContextMenuState } from "@skateshop/ui/lib/data-grid-types";

import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@skateshop/ui/components/menu";
import {
  type ReactTable,
  type RowData,
  Subscribe,
} from "@tanstack/react-table";
import { toast } from "@ui-sdk/react/toast";
import { CopyIcon, EraserIcon, ScissorsIcon, Trash2Icon } from "lucide-react";
import * as React from "react";

interface DataGridContextMenuProps<TData extends RowData> {
  table: ReactTable<DataGridFeatures, TData, unknown>;
  dataGridRef: React.RefObject<HTMLDivElement | null>;
}

export function DataGridContextMenu<TData extends RowData>(
  props: DataGridContextMenuProps<TData>,
) {
  return (
    <Subscribe source={props.table.atoms.contextMenu}>
      {(contextMenu) =>
        contextMenu.open ? (
          <ContextMenu {...props} contextMenu={contextMenu} />
        ) : null
      }
    </Subscribe>
  );
}

interface ContextMenuProps<
  TData extends RowData,
> extends DataGridContextMenuProps<TData> {
  contextMenu: ContextMenuState;
}

const ContextMenu = React.memo(ContextMenuImpl, (prev, next) => {
  if (prev.contextMenu.open !== next.contextMenu.open) return false;
  if (!next.contextMenu.open) return true;
  return (
    prev.contextMenu.x === next.contextMenu.x &&
    prev.contextMenu.y === next.contextMenu.y
  );
}) as typeof ContextMenuImpl;

function ContextMenuImpl<TData extends RowData>({
  table,
  dataGridRef,
  contextMenu,
}: ContextMenuProps<TData>) {
  const canEditCells = table.getCanEditSelectedCells();
  const canDeleteRows = table.getCanDeleteRows();

  const triggerStyle = React.useMemo<React.CSSProperties>(
    () => ({
      position: "fixed",
      left: `${contextMenu.x}px`,
      top: `${contextMenu.y}px`,
      width: "1px",
      height: "1px",
      padding: 0,
      margin: 0,
      border: "none",
      background: "transparent",
      pointerEvents: "none",
      opacity: 0,
    }),
    [contextMenu.x, contextMenu.y],
  );

  const onFinalFocus = React.useCallback(() => {
    const focusedCell = table.getFocusedCell();
    if (focusedCell && table.options.onCellFocus) {
      table.options.onCellFocus({
        rowId: focusedCell.row.id,
        columnId: focusedCell.column.id,
      });
      return null;
    }
    return dataGridRef.current;
  }, [table, dataGridRef]);

  const onOpenChange = React.useCallback(
    (open: boolean) => {
      if (!open) table.closeContextMenu();
    },
    [table],
  );

  const onCopy = React.useCallback(() => {
    void table.copySelectedCells();
  }, [table]);

  const onCut = React.useCallback(() => {
    void table.cutSelectedCells();
  }, [table]);

  const onClear = React.useCallback(() => {
    const clearedCount = table.clearCells(table.getSelectedCells());
    if (clearedCount === 0) return;

    toast.success(
      `${clearedCount} cell${clearedCount !== 1 ? "s" : ""} cleared`,
    );
  }, [table]);

  const onDelete = React.useCallback(() => {
    const rowIds = new Set(table.getSelectedCells().map((cell) => cell.rowId));
    if (rowIds.size === 0) return;

    table.deleteRows(Array.from(rowIds));

    toast.success(`${rowIds.size} row${rowIds.size !== 1 ? "s" : ""} deleted`);
  }, [table]);

  return (
    <Menu open={contextMenu.open} onOpenChange={onOpenChange}>
      <MenuTrigger tabIndex={-1} aria-hidden="true" style={triggerStyle} />
      <MenuContent
        data-grid-popover=""
        align="start"
        className="w-48"
        finalFocus={onFinalFocus}
      >
        <MenuItem onSelect={onCopy}>
          <CopyIcon aria-hidden="true" />
          Copy
        </MenuItem>
        <MenuItem onSelect={onCut} disabled={!canEditCells}>
          <ScissorsIcon aria-hidden="true" />
          Cut
        </MenuItem>
        <MenuItem onSelect={onClear} disabled={!canEditCells}>
          <EraserIcon aria-hidden="true" />
          Clear
        </MenuItem>
        {canDeleteRows && (
          <>
            <MenuSeparator />
            <MenuItem
              className="text-destructive data-highlighted:bg-destructive/10"
              onSelect={onDelete}
            >
              <Trash2Icon aria-hidden="true" />
              Delete rows
            </MenuItem>
          </>
        )}
      </MenuContent>
    </Menu>
  );
}
