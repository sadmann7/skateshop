"use client";

import type { DataTableFeatures } from "@skateshop/ui/lib/data-table-features";

import { Button } from "@skateshop/ui/components/button";
import {
  Faceted,
  FacetedContent,
  FacetedEmpty,
  FacetedGroup,
  FacetedInput,
  FacetedItem,
  FacetedItemIndicator,
  FacetedList,
  FacetedTrigger,
} from "@skateshop/ui/components/faceted";
import {
  type ReactTable,
  type RowData,
  Subscribe,
} from "@tanstack/react-table";
import { cn } from "cn";
import { Settings2Icon } from "lucide-react";
import * as React from "react";

interface DataTableViewOptionsProps<
  TData extends RowData,
> extends React.ComponentProps<typeof FacetedContent> {
  table: ReactTable<DataTableFeatures, TData, unknown>;
  disabled?: boolean;
}

export function DataTableViewOptions<TData extends RowData>({
  table,
  disabled,
  className,
  ...props
}: DataTableViewOptionsProps<TData>) {
  const columns = React.useMemo(
    () =>
      table
        .getAllLeafColumns()
        .filter(
          (column) => column.accessorFn !== undefined && column.getCanHide(),
        ),
    [table],
  );

  return (
    <Subscribe source={table.atoms.columnVisibility}>
      {(columnVisibility) => (
        <Faceted
          multiple
          value={columns
            .filter((column) => columnVisibility[column.id] !== false)
            .map((column) => column.id)}
          onValueChange={(visibleIds) => {
            const visible = new Set(visibleIds);
            for (const column of columns) {
              const isVisible = visible.has(column.id);
              if (column.getIsVisible() !== isVisible) {
                column.toggleVisibility(isVisible);
              }
            }
          }}
          items={columns.map((column) => ({
            value: column.id,
            label: column.columnDef.meta?.label ?? column.id,
          }))}
        >
          <FacetedTrigger
            render={
              <Button
                aria-label="View columns"
                variant="outline"
                className="ms-auto"
                disabled={disabled}
              />
            }
          >
            <Settings2Icon
              aria-hidden="true"

              className="text-muted-foreground"
            />
            View
          </FacetedTrigger>
          <FacetedContent
            aria-label="Columns"
            className={cn("w-44", className)}
            {...props}
          >
            <FacetedInput placeholder="Search columns..." />
            <FacetedList>
              <FacetedEmpty>No columns found.</FacetedEmpty>
              <FacetedGroup>
                {columns.map((column) => (
                  <FacetedItem key={column.id} value={column.id}>
                    <bdi className="truncate">
                      {column.columnDef.meta?.label ?? column.id}
                    </bdi>
                    <FacetedItemIndicator />
                  </FacetedItem>
                ))}
              </FacetedGroup>
            </FacetedList>
          </FacetedContent>
        </Faceted>
      )}
    </Subscribe>
  );
}
