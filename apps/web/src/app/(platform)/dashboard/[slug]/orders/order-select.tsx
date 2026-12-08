"use client";

import type { DataTableFeatures } from "@skateshop/ui/lib/data-table-features";

import { Checkbox } from "@skateshop/ui/components/checkbox";
import {
  type Row,
  type RowData,
  Subscribe,
  type Table,
} from "@tanstack/react-table";

export function SelectPageCheckbox<TData extends RowData>({
  table,
  label,
}: {
  table: Table<DataTableFeatures, TData>;
  label: string;
}) {
  return (
    <Subscribe source={table.store} selector={(state) => state.rowSelection}>
      {() => {
        const rows = table
          .getRowModel()
          .rows.filter((row) => row.getCanSelect());
        const selectedCount = rows.filter((row) => row.getIsSelected()).length;
        return (
          <Checkbox
            data-select-page=""
            aria-label={label}
            disabled={rows.length === 0}
            checked={
              selectedCount === 0
                ? false
                : selectedCount === rows.length
                  ? true
                  : "indeterminate"
            }
            onCheckedChange={(checked) => {
              for (const row of rows) row.toggleSelected(checked === true);
            }}
            className="relative z-10"
          />
        );
      }}
    </Subscribe>
  );
}

export function SelectRowCheckbox<TData extends RowData>({
  row,
  label,
}: {
  row: Row<DataTableFeatures, TData>;
  label: string;
}) {
  return (
    <Subscribe
      source={row.table.store}
      selector={(state) => state.rowSelection[row.id] === true}
    >
      {(isSelected) => (
        <Checkbox
          aria-label={label}
          checked={isSelected}
          onCheckedChange={(checked) => row.toggleSelected(checked === true)}
          className="relative z-10"
        />
      )}
    </Subscribe>
  );
}
