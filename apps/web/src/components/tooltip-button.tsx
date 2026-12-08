"use client";

import type * as React from "react";

import { Button } from "@skateshop/ui/components/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@skateshop/ui/components/tooltip";

export function TooltipButton({
  label,
  side,
  children,
  ...props
}: {
  label: string;
  side?: React.ComponentProps<typeof TooltipContent>["side"];
  children: React.ReactNode;
} & Omit<React.ComponentProps<typeof Button>, "aria-label" | "children">) {
  return (
    <Tooltip type="label">
      <TooltipTrigger
        render={
          <Button type="button" variant="ghost" size="icon-sm" {...props} />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent side={side}>{label}</TooltipContent>
    </Tooltip>
  );
}
