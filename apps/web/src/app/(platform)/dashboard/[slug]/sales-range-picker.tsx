"use client";

import type { SalesRange } from "@skateshop/db/sales-window";

import {
  SegmentedControl,
  SegmentedControlItem,
} from "@skateshop/ui/components/segmented-control";
import { useQueryState } from "nuqs";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { useTransition } from "react";

import { salesRangeOptions, salesRangeParser } from "@/lib/sales-range";

export function SalesRangePicker() {
  return (
    <NuqsAdapter>
      <SalesRangeControl />
    </NuqsAdapter>
  );
}

function SalesRangeControl() {
  const [isPending, startTransition] = useTransition();
  const [range, setRange] = useQueryState(
    "range",
    salesRangeParser.withOptions({ startTransition }),
  );

  return (
    <SegmentedControl
      aria-label="Date range"
      aria-busy={isPending || undefined}
      value={range}
      onValueChange={(value) => {
        void setRange(value as SalesRange);
      }}
    >
      {salesRangeOptions.map((option) => (
        <SegmentedControlItem
          key={option.value}
          value={option.value}
          aria-label={option.description}
        >
          {option.label}
        </SegmentedControlItem>
      ))}
    </SegmentedControl>
  );
}
