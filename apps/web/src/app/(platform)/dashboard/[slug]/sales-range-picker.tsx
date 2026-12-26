"use client";

import type { SalesRange } from "@skateshop/db/sales-window";

import {
  SegmentedControl,
  SegmentedControlItem,
} from "@skateshop/ui/components/segmented-control";
import { useQueryState } from "nuqs";
import { NuqsAdapter } from "nuqs/adapters/next/app";
import { useTransition } from "react";

import { useTimeZoneCookie } from "@/hooks/use-time-zone-cookie";
import {
  getPeriodName,
  salesRangeOptions,
  salesRangeParser,
} from "@/lib/sales-range";

export function SalesRangePicker({ timeZone }: { timeZone: string }) {
  return (
    <NuqsAdapter>
      <SalesRangeControl timeZone={timeZone} />
    </NuqsAdapter>
  );
}

function SalesRangeControl({ timeZone }: { timeZone: string }) {
  useTimeZoneCookie(timeZone);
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

export function SalesRangeLegend({ range }: { range: SalesRange }) {
  const period = getPeriodName(range);

  return (
    <div
      aria-hidden="true"
      className="flex items-center gap-4 text-xs leading-4 text-muted-foreground"
    >
      <span className="flex items-center gap-1.5">
        <span className="h-0.5 w-3 rounded-full bg-cobalt" />
        <bdi>Last {period}</bdi>
      </span>
      <span className="flex items-center gap-1.5">
        <span className="w-3 border-t border-dashed border-muted-foreground/70" />
        <bdi>
          {period.charAt(0).toUpperCase()}
          {period.slice(1)} before
        </bdi>
      </span>
    </div>
  );
}
