"use client";

import type { DataGridFeatures } from "@skateshop/ui/lib/data-grid-features";

import { ownerDocument } from "@base-ui/utils/owner";
import { activeElement } from "@base-ui/utils/shadowDom";
import {
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuGroup,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "@skateshop/ui/components/menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@skateshop/ui/components/tooltip";
import {
  getColumnFitSize,
  getColumnLabel,
  getColumnVariantLabel,
  getIsEventOnScrollbar,
} from "@skateshop/ui/lib/data-grid-utils";
import {
  type Column,
  type Header,
  type ReactTable,
  type RowData,
  type SortDirection,
  Subscribe,
} from "@tanstack/react-table";
import { cn } from "cn";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ChevronDownIcon,
  ChevronUpIcon,
  EyeOffIcon,
  PinIcon,
  PinOffIcon,
  XIcon,
} from "lucide-react";
import * as React from "react";

interface DataGridColumnHeaderProps<
  TData extends RowData,
  TValue,
> extends React.ComponentProps<typeof MenuTrigger> {
  table: ReactTable<DataGridFeatures, TData, unknown>;
  header: Header<DataGridFeatures, TData, TValue>;
}

export function DataGridColumnHeader<TData extends RowData, TValue>(
  props: DataGridColumnHeaderProps<TData, TValue>,
) {
  return (
    <Subscribe
      source={props.table.atoms.columnResizing}
      selector={(columnResizing) => columnResizing.isResizingColumn}
    >
      {(resizingColumnId) => (
        <DataGridColumnHeaderContent
          {...props}
          resizingColumnId={resizingColumnId}
        />
      )}
    </Subscribe>
  );
}

function DataGridColumnHeaderContent<TData extends RowData, TValue>({
  table,
  header,
  resizingColumnId,
  onPointerDown,
  onMouseDown,
  className,
  ...props
}: DataGridColumnHeaderProps<TData, TValue> & {
  resizingColumnId: string | false;
}) {
  const column = header.column;
  const isAnyColumnResizing = resizingColumnId !== false;
  const label = getColumnLabel(column);

  const meta = column.columnDef.meta;
  const columnVariant = getColumnVariantLabel(meta);
  const ColumnIcon =
    meta?.icon === null ? null : (meta?.icon ?? columnVariant?.icon);

  const onTriggerPointerDown = React.useCallback(
    (event: React.PointerEvent<HTMLButtonElement>) => {
      onPointerDown?.(event);
      if (event.defaultPrevented) return;

      if (getIsEventOnScrollbar(event)) return;
      if (event.button !== 0) return;
      table.selectColumnCells(column.id);
    },
    [table, column.id, onPointerDown],
  );

  const onTriggerMouseDown = React.useCallback(
    (event: React.MouseEvent<HTMLButtonElement>) => {
      onMouseDown?.(event);
      if (event.defaultPrevented) return;

      if (getIsEventOnScrollbar(event)) event.preventDefault();
    },
    [onMouseDown],
  );

  return (
    <>
      <Menu modal={false}>
        <MenuTrigger
          tabIndex={-1}
          className={cn(
            "flex size-full items-center justify-between gap-2 p-2 text-sm outline-none hover:bg-accent/40 focus-visible:ring-1 focus-visible:ring-ring focus-visible:-outline-offset-2 focus-visible:ring-inset data-open:bg-accent/40 [&_svg]:size-4",
            isAnyColumnResizing && "pointer-events-none",
            className,
          )}
          onPointerDown={onTriggerPointerDown}
          onMouseDown={onTriggerMouseDown}
          {...props}
        >
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            {ColumnIcon &&
              (columnVariant ? (
                <Tooltip delay={100}>
                  <TooltipTrigger
                    render={
                      <ColumnIcon className="size-3.5 shrink-0 text-muted-foreground" />
                    }
                  />
                  <TooltipContent side="top">
                    <p>{columnVariant.label}</p>
                  </TooltipContent>
                </Tooltip>
              ) : (
                <ColumnIcon className="size-3.5 shrink-0 text-muted-foreground" />
              ))}
            <span className="truncate">{label}</span>
          </div>
          <ChevronDownIcon
            aria-hidden="true"
            className="shrink-0 text-muted-foreground"
          />
        </MenuTrigger>
        <MenuContent align="start" sideOffset={1} className="w-60">
          <DataGridColumnMenuItems column={column} />
        </MenuContent>
      </Menu>
      {header.column.getCanResize() && (
        <DataGridColumnResizer
          table={table}
          header={header}
          label={label}
          isResizing={resizingColumnId === column.id}
          isNextColumnPinned={getIsNextColumnPinned(header)}
        />
      )}
    </>
  );
}

interface DataGridColumnMenuItemsProps<TData extends RowData, TValue> {
  column: Column<DataGridFeatures, TData, TValue>;
}

function DataGridColumnMenuItems<TData extends RowData, TValue>({
  column,
}: DataGridColumnMenuItemsProps<TData, TValue>) {
  const { table } = column;
  const canSort = column.getCanSort();
  const canPin = column.getCanPin();
  const canOrder = column.getCanOrder();
  const sortDirection = column.getIsSorted();
  const pinnedPosition = column.getIsPinned();

  const isRtl = table.options.dir === "rtl";
  const leftStep = isRtl ? 1 : -1;
  const leftPosition = isRtl ? "end" : "start";
  const rightPosition = isRtl ? "start" : "end";

  function onSortingChange(direction: SortDirection) {
    table.setSorting((prev) => {
      const sort = { id: column.id, desc: direction === "desc" };
      if (!column.getCanMultiSort()) return [sort];
      return [sort, ...prev.filter((item) => item.id !== column.id)].slice(
        0,
        table.options.maxMultiSortColCount,
      );
    });
  }

  return (
    <>
      {canSort && (
        <MenuGroup>
          <MenuCheckboxItem
            className="[&_svg]:text-muted-foreground"
            value="asc"
            checked={sortDirection === "asc"}
            closeOnSelect
            onCheckedChange={() => onSortingChange("asc")}
          >
            <ChevronUpIcon aria-hidden="true" />
            Sort ascending
          </MenuCheckboxItem>
          <MenuCheckboxItem
            className="[&_svg]:text-muted-foreground"
            value="desc"
            checked={sortDirection === "desc"}
            closeOnSelect
            onCheckedChange={() => onSortingChange("desc")}
          >
            <ChevronDownIcon aria-hidden="true" />
            Sort descending
          </MenuCheckboxItem>
          {sortDirection && (
            <MenuItem
              className="[&_svg]:text-muted-foreground"
              onSelect={() => column.clearSorting()}
            >
              <XIcon aria-hidden="true" />
              Remove sort
            </MenuItem>
          )}
        </MenuGroup>
      )}
      {canPin && (
        <>
          {canSort && <MenuSeparator />}
          <MenuGroup>
            {(
              [
                ["left", leftPosition],
                ["right", rightPosition],
              ] as const
            ).map(([side, position]) => {
              const isPinned = pinnedPosition === position;

              return (
                <MenuItem
                  key={side}
                  className="[&_svg]:text-muted-foreground"
                  onSelect={() => column.pin(isPinned ? false : position)}
                >
                  {isPinned ? (
                    <PinOffIcon aria-hidden="true" />
                  ) : (
                    <PinIcon aria-hidden="true" />
                  )}
                  {isPinned ? `Unpin from ${side}` : `Pin to ${side}`}
                </MenuItem>
              );
            })}
          </MenuGroup>
        </>
      )}
      {canOrder && (
        <>
          {(canSort || canPin) && <MenuSeparator />}
          <MenuGroup>
            <MenuItem
              className="[&_svg]:text-muted-foreground"
              disabled={!column.getCanMove(leftStep)}
              onSelect={() => column.move(leftStep)}
            >
              <ArrowLeftIcon aria-hidden="true" />
              Move left
            </MenuItem>
            <MenuItem
              className="[&_svg]:text-muted-foreground"
              disabled={!column.getCanMove(-leftStep)}
              onSelect={() => column.move(-leftStep)}
            >
              <ArrowRightIcon aria-hidden="true" />
              Move right
            </MenuItem>
          </MenuGroup>
        </>
      )}
      {column.getCanHide() && (
        <>
          {(canSort || canPin || canOrder) && <MenuSeparator />}
          <MenuItem
            className="[&_svg]:text-muted-foreground"
            onSelect={() => column.toggleVisibility(false)}
          >
            <EyeOffIcon aria-hidden="true" />
            Hide column
          </MenuItem>
        </>
      )}
    </>
  );
}

interface DataGridColumnResizerProps<
  TData extends RowData,
  TValue,
> extends DataGridColumnHeaderProps<TData, TValue> {
  label: string;
  isResizing: boolean;
  isNextColumnPinned: boolean;
}

const DataGridColumnResizer = React.memo(
  DataGridColumnResizerImpl,
  (prev, next) =>
    prev.isResizing === next.isResizing &&
    prev.isNextColumnPinned === next.isNextColumnPinned &&
    prev.label === next.label,
) as typeof DataGridColumnResizerImpl;

function DataGridColumnResizerImpl<TData extends RowData, TValue>({
  table,
  header,
  label,
  isResizing,
  isNextColumnPinned,
}: DataGridColumnResizerProps<TData, TValue>) {
  const defaultColumnDef = table.getDefaultColumnDef();
  const minSize =
    header.column.columnDef.minSize ?? defaultColumnDef.minSize ?? 0;
  const maxSize =
    header.column.columnDef.maxSize ??
    defaultColumnDef.maxSize ??
    Number.POSITIVE_INFINITY;

  const onPointerDown = React.useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    [],
  );

  const onResizeStart = React.useCallback(
    (
      event:
        | React.MouseEvent<HTMLDivElement>
        | React.TouchEvent<HTMLDivElement>,
    ) => {
      if (event.type === "mousedown") event.preventDefault();
      if (table.getEditingCell()) {
        const element = activeElement(ownerDocument(event.currentTarget));
        if (element instanceof HTMLElement) element.blur();
        table.stopEditing();
      }
      header.getResizeHandler()(event);
    },
    [header, table],
  );

  const onDoubleClick = React.useCallback(
    (event: React.MouseEvent<HTMLDivElement>) => {
      const column = header.column;
      const gridElement =
        event.currentTarget.closest<HTMLElement>('[role="grid"]');
      const fitSize = gridElement
        ? getColumnFitSize({
            gridElement,
            columnId: column.id,
            minSize,
            maxSize,
          })
        : null;

      if (fitSize === null) {
        column.resetSize();
        return;
      }

      table.setColumnSizing((prev) => ({ ...prev, [column.id]: fitSize }));
    },
    [header.column, table, minSize, maxSize],
  );

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={`Resize ${label} column`}
      aria-valuenow={header.column.getSize()}
      aria-valuemin={minSize}
      aria-valuemax={Number.isFinite(maxSize) ? maxSize : undefined}
      tabIndex={-1}
      className={cn(
        "absolute top-0 h-full w-0.5 cursor-ew-resize touch-none bg-border transition-opacity select-none after:absolute after:inset-y-0 after:content-[''] hover:bg-primary focus:bg-primary focus:outline-none",
        isNextColumnPinned
          ? "inset-e-0 after:-inset-s-4 after:inset-e-0"
          : "-inset-e-px after:-inset-x-2",
        isResizing ? "z-30 bg-primary" : "z-10 opacity-0 hover:opacity-100",
      )}
      onPointerDown={onPointerDown}
      onMouseDown={onResizeStart}
      onTouchStart={onResizeStart}
      onDoubleClick={onDoubleClick}
    />
  );
}

function getIsNextColumnPinned<TData extends RowData, TValue>(
  header: Header<DataGridFeatures, TData, TValue>,
) {
  return !!header.headerGroup?.headers[header.index + 1]?.column.getIsPinned();
}
