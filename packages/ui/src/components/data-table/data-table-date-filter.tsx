"use client";

import type { DataTableFeatures } from "@skateshop/ui/lib/data-table-features";

import { Button } from "@skateshop/ui/components/button";
import { Calendar } from "@skateshop/ui/components/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@skateshop/ui/components/popover";
import { Separator } from "@skateshop/ui/components/separator";
import {
  formatFilterDate,
  parseFilterDate,
} from "@skateshop/ui/lib/data-table-utils";
import { formatDate } from "@skateshop/ui/lib/format";
import { type Column, type RowData, Subscribe } from "@tanstack/react-table";
import { CalendarIcon, XCircleIcon } from "lucide-react";
import * as React from "react";

interface DataTableDateFilterProps<TData extends RowData> {
  column: Column<DataTableFeatures, TData>;
  title?: string;
  multiple?: boolean;
}

export function DataTableDateFilter<TData extends RowData>({
  column,
  ...props
}: DataTableDateFilterProps<TData>) {
  return (
    <Subscribe
      source={column.table.atoms.columnFilters}
      selector={() => column.getFilterValue()}
    >
      {(filterValue) => (
        <DataTableDateFilterContent
          column={column}
          columnFilterValue={filterValue}
          {...props}
        />
      )}
    </Subscribe>
  );
}

function DataTableDateFilterContent<TData extends RowData>({
  column,
  title = column.columnDef.meta?.label ?? column.id,
  multiple,
  columnFilterValue,
}: DataTableDateFilterProps<TData> & {
  columnFilterValue: unknown;
}) {
  const dates = parseColumnFilterValue(columnFilterValue);
  const from = dates[0];
  const to = multiple ? (dates[1] ?? dates[0]) : undefined;
  const hasValue = from !== undefined;

  function onRangeChange(value: unknown) {
    if (!Array.isArray(value)) {
      column.setFilterValue(undefined);
      return;
    }
    const [start, end] = value as [string | undefined, string | undefined];
    const first = start ?? end;
    const last = end ?? start;
    if (!first || !last) {
      column.setFilterValue(undefined);
    } else if (first === last) {
      column.setFilterValue(first);
    } else {
      column.setFilterValue([first, last]);
    }
  }

  function onSingleChange(value: unknown) {
    column.setFilterValue(typeof value === "string" ? value : undefined);
  }

  function onReset(event: React.MouseEvent) {
    event.stopPropagation();
    column.setFilterValue(undefined);
  }

  const dateText =
    from === undefined
      ? ""
      : to !== undefined && to !== from
        ? `${formatCalendarDate(from)} - ${formatCalendarDate(to)}`
        : formatCalendarDate(from);

  return (
    <Popover>
      <PopoverTrigger
        render={<Button variant="outline" className="max-w-full shrink" />}
      >
        {hasValue ? (
          <span
            aria-hidden="true"
            className="rounded-sm opacity-70 transition-opacity hover:opacity-100"
            onClick={onReset}
          >
            <XCircleIcon />
          </span>
        ) : (
          <CalendarIcon aria-hidden="true" />
        )}
        <span className="flex min-w-0 items-center gap-2">
          <bdi className="truncate">{title}</bdi>
          {hasValue && (
            <>
              <Separator
                orientation="vertical"
                className="mx-0.5 data-vertical:h-4 data-vertical:self-center"
              />
              <bdi className="truncate">{dateText}</bdi>
            </>
          )}
        </span>
      </PopoverTrigger>
      <PopoverContent
        aria-label={`${title} filter`}
        className="w-auto gap-0 p-0"
        align="start"
      >
        {multiple ? (
          <Calendar
            autoFocus
            captionLayout="dropdown"
            mode="range"
            value={from !== undefined && to !== undefined ? [from, to] : null}
            onValueChange={onRangeChange}
          />
        ) : (
          <Calendar
            autoFocus
            captionLayout="dropdown"
            mode="single"
            value={from ?? null}
            onValueChange={onSingleChange}
          />
        )}
        {hasValue && (
          <div className="border-t border-border p-3">
            <Button
              aria-label={`Clear ${title} filter`}
              variant="outline"
              className="w-full"
              onClick={onReset}
            >
              Clear
            </Button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

function parseColumnFilterValue(value: unknown) {
  const items = Array.isArray(value) ? value : value == null ? [] : [value];
  return items.flatMap((item) => {
    const date = parseFilterDate(item);
    return date ? [formatFilterDate(date)] : [];
  });
}

function formatCalendarDate(value: string) {
  return formatDate(parseFilterDate(value), { month: "short" });
}
