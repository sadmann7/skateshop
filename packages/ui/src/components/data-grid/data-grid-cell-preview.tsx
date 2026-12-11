import type { DataGridFeatures } from "@skateshop/ui/lib/data-grid-features";
import type { RowHeightValue } from "@skateshop/ui/lib/data-grid-types";
import type {
  Cell,
  ColumnPinningPosition,
  RowData,
} from "@tanstack/react-table";

import { Badge } from "@skateshop/ui/components/badge";
import { useCellValue } from "@skateshop/ui/components/data-grid/data-grid-cell";
import {
  CELL_TINTS,
  formatNumberForDisplay,
  getCellLayoutStyle,
  getNumberCellValue,
  getOptionCellValue,
  getOptionLabel,
  getTextCellValue,
} from "@skateshop/ui/lib/data-grid-utils";
import { cn } from "cn";
import * as React from "react";

const LINE_CLAMP_CLASS_NAMES: Record<RowHeightValue, string> = {
  short: "block truncate",
  medium: "line-clamp-2",
  tall: "line-clamp-3",
  "extra-tall": "line-clamp-4",
};

interface DataGridCellPreviewProps<TData extends RowData> {
  cell: Cell<DataGridFeatures, TData>;
  columnIndex: number;
  width: number;
  rowHeight: RowHeightValue;
  isSelected: boolean;
  isSearchMatch: boolean;
  isActiveSearchMatch: boolean;
  readOnly: boolean;
  pinned: ColumnPinningPosition;
  pinnedOffset: number;
  grow: boolean;
  showStartBorder: boolean;
  showEndBorder: boolean;
}

export function DataGridCellPreview<TData extends RowData>({
  cell,
  columnIndex,
  width,
  rowHeight,
  isSelected,
  isSearchMatch,
  isActiveSearchMatch,
  readOnly,
  pinned,
  pinnedOffset,
  grow,
  showStartBorder,
  showEndBorder,
}: DataGridCellPreviewProps<TData>) {
  const value = useCellValue(cell);
  const { className, content } = getPreviewContent({
    cell,
    value,
    rowHeight,
  });
  const columnId = cell.column.id;
  const isTinted = isSelected || isSearchMatch || isActiveSearchMatch;

  return (
    <div
      role="gridcell"
      aria-colindex={columnIndex + 1}
      aria-selected={isSelected}
      aria-readonly={readOnly || undefined}
      data-slot="data-grid-cell"
      data-preview=""
      data-row-id={cell.row.id}
      data-column-id={columnId}
      className={cn(
        "h-full cursor-default px-2 pt-1.75 pb-2 text-start text-sm",
        className,
        {
          "border-s": showStartBorder,
          "border-e": showEndBorder,
          "text-muted-foreground": readOnly,
          "bg-background": !isTinted,
          [CELL_TINTS.tinted]: isTinted,
          [CELL_TINTS.selected]: isSelected,
          [CELL_TINTS.activeSearchMatch]: isActiveSearchMatch && !isSelected,
          [CELL_TINTS.searchMatch]:
            isSearchMatch && !isActiveSearchMatch && !isSelected,
          [CELL_TINTS.darkActiveSearchMatch]: isActiveSearchMatch,
          [CELL_TINTS.darkSearchMatch]: isSearchMatch && !isActiveSearchMatch,
        },
      )}
      style={getCellLayoutStyle({ width, pinned, pinnedOffset, grow })}
    >
      {content}
    </div>
  );
}

function getPreviewContent<TData extends RowData>({
  cell,
  value,
  rowHeight,
}: Pick<DataGridCellPreviewProps<TData>, "cell" | "rowHeight"> & {
  value: unknown;
}): {
  className?: string;
  content: React.ReactNode;
} {
  const meta = cell.column.columnDef.meta;
  const lineClampClassName = cn(
    "w-fit max-w-full wrap-anywhere",
    LINE_CLAMP_CLASS_NAMES[rowHeight],
  );

  switch (meta?.variant) {
    case "number": {
      const number = getNumberCellValue(value);
      return {
        content: (
          <div dir="auto" className={cn(lineClampClassName, "tabular-nums")}>
            {number === null ? "" : formatNumberForDisplay(number, meta.format)}
          </div>
        ),
      };
    }
    case "select": {
      const option = getOptionCellValue(value);
      return {
        content: option ? (
          <Badge dir="auto" variant="secondary" className="max-w-full">
            <span className="truncate">
              {getOptionLabel(meta.options, option)}
            </span>
          </Badge>
        ) : null,
      };
    }
    default:
      return {
        content: (
          <div dir="auto" className={lineClampClassName}>
            {getTextCellValue(value)}
          </div>
        ),
      };
  }
}
