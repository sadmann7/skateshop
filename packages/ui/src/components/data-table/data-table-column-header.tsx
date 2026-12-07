"use client";

import type { DataTableFeatures } from "@skateshop/ui/lib/data-table-features";

import {
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuTrigger,
} from "@skateshop/ui/components/menu";
import {
  type Column,
  type RowData,
  type SortDirection,
  type SortingState,
  Subscribe,
} from "@tanstack/react-table";
import { cn } from "cn";
import {
  ChevronDownIcon,
  ChevronsUpDownIcon,
  ChevronUpIcon,
  EyeOffIcon,
} from "lucide-react";
import * as React from "react";

interface DataTableColumnHeaderProps<
  TData extends RowData,
  TValue,
> extends React.ComponentProps<typeof MenuTrigger> {
  column: Column<DataTableFeatures, TData, TValue>;
  label?: string;
}

export function DataTableColumnHeader<TData extends RowData, TValue>({
  column,
  label = column.columnDef.meta?.label ?? column.id,
  className,
  ...props
}: DataTableColumnHeaderProps<TData, TValue>) {
  if (!column.getCanSort() && !column.getCanHide()) {
    return (
      <div title={label} className={cn("truncate", className)}>
        {label}
      </div>
    );
  }

  return (
    <Subscribe
      source={column.table.store}
      selector={(state) => ({
        isVisible: state.columnVisibility[column.id] !== false,
        sortDirection: getSortDirection(state.sorting, column.id),
      })}
    >
      {(headerState) => (
        <DataTableColumnHeaderMenu
          column={column}
          label={label}
          className={className}
          isVisible={headerState.isVisible}
          sortDirection={headerState.sortDirection}
          {...props}
        />
      )}
    </Subscribe>
  );
}

interface DataTableColumnHeaderMenuProps<
  TData extends RowData,
  TValue,
> extends DataTableColumnHeaderProps<TData, TValue> {
  label: string;
  isVisible: boolean;
  sortDirection: SortDirection | "none";
}

function DataTableColumnHeaderMenu<TData extends RowData, TValue>({
  column,
  label,
  className,
  isVisible,
  sortDirection,
  ...props
}: DataTableColumnHeaderMenuProps<TData, TValue>) {
  function onSortDirectionChange(direction: SortDirection) {
    if (sortDirection === direction) {
      column.clearSorting();
      return;
    }

    column.table.setSorting((prev) => {
      const sort = { id: column.id, desc: direction === "desc" };
      if (!column.getCanMultiSort()) return [sort];
      return [sort, ...prev.filter((item) => item.id !== column.id)].slice(
        0,
        column.table.options.maxMultiSortColCount,
      );
    });
  }

  return (
    <Menu>
      <MenuTrigger
        className={cn(
          "-ms-1.5 flex h-8 max-w-[calc(100%+(--spacing(1.5)))] min-w-0 items-center gap-1.5 rounded-md px-2 py-1.5 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none rtl:flex-row-reverse data-open:bg-muted [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground",
          className,
        )}
        title={label}
        {...props}
      >
        <bdi className="truncate">{label}</bdi>
        {column.getCanSort() &&
          (sortDirection === "desc" ? (
            <ChevronDownIcon />
          ) : sortDirection === "asc" ? (
            <ChevronUpIcon />
          ) : (
            <ChevronsUpDownIcon />
          ))}
      </MenuTrigger>
      <MenuContent align="start" className="min-w-32">
        {column.getCanSort() && (
          <>
            <MenuCheckboxItem
              className="[&_svg]:text-muted-foreground"
              value="asc"
              checked={sortDirection === "asc"}
              closeOnSelect
              onCheckedChange={() => onSortDirectionChange("asc")}
            >
              <ChevronUpIcon />
              Asc
            </MenuCheckboxItem>
            <MenuCheckboxItem
              className="[&_svg]:text-muted-foreground"
              value="desc"
              checked={sortDirection === "desc"}
              closeOnSelect
              onCheckedChange={() => onSortDirectionChange("desc")}
            >
              <ChevronDownIcon />
              Desc
            </MenuCheckboxItem>
          </>
        )}
        {column.getCanHide() && (
          <MenuCheckboxItem
            className="[&_svg]:text-muted-foreground"
            value="hide"
            checked={!isVisible}
            closeOnSelect
            onCheckedChange={() => column.toggleVisibility(false)}
          >
            <EyeOffIcon />
            Hide
          </MenuCheckboxItem>
        )}
      </MenuContent>
    </Menu>
  );
}

function getSortDirection(
  sorting: SortingState,
  columnId: string,
): SortDirection | "none" {
  const sort = sorting.find((sort) => sort.id === columnId);
  if (!sort) return "none";
  return sort.desc ? "desc" : "asc";
}
