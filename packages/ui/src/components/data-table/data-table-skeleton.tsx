import type * as React from "react";

import { Skeleton } from "@skateshop/ui/components/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@skateshop/ui/components/table";
import { cn } from "cn";

interface DataTableSkeletonProps extends React.ComponentProps<"div"> {
  columnCount: number;
  rowCount?: number;
  filterCount?: number;
  actionCount?: number;
  cellWidths?: string[];
  withSearch?: boolean;
  withViewOptions?: boolean;
  withPagination?: boolean;
  withSelection?: boolean;
  shrinkZero?: boolean;
}

export function DataTableSkeleton({
  columnCount,
  rowCount = 10,
  filterCount = 0,
  actionCount = 0,
  cellWidths = ["auto"],
  withSearch = false,
  withViewOptions = true,
  withPagination = true,
  withSelection = true,
  shrinkZero = false,
  className,
  ...props
}: DataTableSkeletonProps) {
  const cozyCellWidths = Array.from(
    { length: columnCount },
    (_, index) => cellWidths[index % cellWidths.length] ?? "auto",
  );

  return (
    <div
      data-slot="data-table-skeleton"
      role="status"
      className={cn("flex w-full flex-col gap-2.5 overflow-auto", className)}
      {...props}
    >
      <span className="sr-only">Loading table…</span>
      <div
        aria-hidden="true"
        className="flex w-full flex-wrap items-start justify-between gap-2 p-1"
      >
        <div className="flex min-w-[min(100%,24rem)] flex-1 flex-wrap items-center gap-2">
          {withSearch ? (
            <Skeleton className="h-9 w-40 rounded-lg lg:w-56" />
          ) : null}
          {Array.from({ length: filterCount }).map((_, i) => (
            <Skeleton key={i} className="h-9 w-24 rounded-lg" />
          ))}
        </div>
        {actionCount > 0 || withViewOptions ? (
          <div className="ms-auto flex items-center gap-2">
            {Array.from({ length: actionCount }).map((_, i) => (
              <Skeleton key={i} className="h-9 w-22 rounded-lg" />
            ))}
            {withViewOptions ? (
              <Skeleton className="h-9 w-19 rounded-lg" />
            ) : null}
          </div>
        ) : null}
      </div>
      <div
        aria-hidden="true"
        className="isolate overflow-hidden rounded-md border"
      >
        <Table className="table-fixed">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              {Array.from({ length: columnCount }).map((_, j) => (
                <TableHead
                  key={j}
                  style={{
                    width: cozyCellWidths[j],
                    minWidth: shrinkZero ? cozyCellWidths[j] : "auto",
                  }}
                >
                  <Skeleton className="h-4 w-full" />
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {Array.from({ length: rowCount }).map((_, i) => (
              <TableRow key={i} className="hover:bg-transparent">
                {Array.from({ length: columnCount }).map((_, j) => (
                  <TableCell
                    key={j}
                    style={{
                      width: cozyCellWidths[j],
                      minWidth: shrinkZero ? cozyCellWidths[j] : "auto",
                    }}
                  >
                    <Skeleton className="h-4 w-full" />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {withPagination ? (
        <div aria-hidden="true" className="flex flex-col gap-2.5">
          <div className="flex w-full flex-col-reverse items-center justify-between gap-4 overflow-auto p-1 sm:flex-row sm:gap-8">
            <div className="flex-1 text-sm whitespace-nowrap">
              {withSelection ? <Skeleton className="h-5 w-28" /> : null}
            </div>
            <div className="flex flex-col-reverse items-center gap-4 sm:flex-row sm:gap-6 lg:gap-8">
              <div className="flex items-center gap-2">
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-9 w-18 rounded-lg" />
              </div>
              <div className="flex items-center justify-center text-sm font-medium">
                <Skeleton className="h-5 w-20" />
              </div>
              <div className="flex items-center gap-2">
                <Skeleton className="hidden size-9 rounded-lg lg:block" />
                <Skeleton className="size-9 rounded-lg" />
                <Skeleton className="size-9 rounded-lg" />
                <Skeleton className="hidden size-9 rounded-lg lg:block" />
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
