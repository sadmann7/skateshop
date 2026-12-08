"use client";

import {
  SegmentedControlIndicator,
  SegmentedControlItem as SegmentedControlItemPrimitive,
  SegmentedControl as SegmentedControlPrimitive,
} from "@ui-sdk/react/segmented-control";
import { cn } from "cn";
import * as React from "react";

function SegmentedControl({
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof SegmentedControlPrimitive>, "children"> & {
  children?: React.ReactNode;
}) {
  return (
    <SegmentedControlPrimitive
      className={cn(
        "relative isolate inline-flex gap-0.5 rounded-lg bg-secondary p-0.5",
        className,
      )}
      {...props}
    >
      <SegmentedControlIndicator className="absolute top-(--segmented-control-indicator-top) left-(--segmented-control-indicator-left) -z-10 h-(--segmented-control-indicator-height) w-(--segmented-control-indicator-width) rounded-md bg-card shadow-edge transition-[left,width] duration-150 ease-out not-data-visible:hidden data-[activation-direction=none]:transition-none motion-reduce:transition-none" />
      {children}
    </SegmentedControlPrimitive>
  );
}

function SegmentedControlItem({
  className,
  ...props
}: React.ComponentProps<typeof SegmentedControlItemPrimitive>) {
  return (
    <SegmentedControlItemPrimitive
      className={cn(
        "inline-flex h-7 min-w-0 cursor-pointer items-center justify-center rounded-md px-2.5 text-[13px]/7 whitespace-nowrap text-soft-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 data-checked:font-medium data-checked:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

export { SegmentedControl, SegmentedControlItem };
