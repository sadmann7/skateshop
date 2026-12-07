"use client";

import { Progress } from "@skateshop/ui/components/progress";
import { cn } from "@skateshop/ui/lib/utils";

interface SetupProgressProps {
  value: number;
  stepIds: string[];
}

export function SetupProgress({ value, stepIds }: SetupProgressProps) {
  return (
    <Progress
      value={value}
      min={0}
      max={stepIds.length}
      aria-label="Store setup progress"
      getValueLabel={(current, details) =>
        `${current ?? 0} of ${details.max} steps complete`
      }
      className="flex gap-1"
    >
      {stepIds.map((id, index) => (
        <span
          key={id}
          aria-hidden="true"
          className={cn(
            "h-1 flex-1 rounded-xs",
            index < value ? "bg-foreground" : "bg-border",
          )}
        />
      ))}
    </Progress>
  );
}
