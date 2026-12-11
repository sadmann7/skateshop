"use client";

import {
  TimeInput as TimeInputPrimitive,
  TimeInputSegment,
} from "@ui-sdk/react/time-input";
import { cn } from "cn";
import * as React from "react";

function TimeInput({
  className,
  ...props
}: React.ComponentProps<typeof TimeInputPrimitive>) {
  return (
    <TimeInputPrimitive
      className={cn(
        "flex h-9 w-full min-w-0 items-center rounded-lg border border-input bg-card px-3 text-base tabular-nums transition-colors outline-none focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20 data-invalid:border-destructive md:text-sm dark:bg-input/30 data-disabled:pointer-events-none data-disabled:cursor-not-allowed data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      {({ segments }) =>
        segments.map((segment) => (
          <TimeInputSegment
            key={segment.key}
            segment={segment}
            className="field-sizing-content rounded-sm px-px text-center text-foreground caret-transparent outline-none focus:bg-accent focus:text-accent-foreground data-empty:text-muted-foreground data-[type=literal]:px-0 data-[type=literal]:text-muted-foreground"
          />
        ))
      }
    </TimeInputPrimitive>
  );
}

export { TimeInput };
