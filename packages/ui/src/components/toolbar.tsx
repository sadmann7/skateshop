"use client";

import {
  ToolbarButton as ToolbarButtonPrimitive,
  ToolbarGroup as ToolbarGroupPrimitive,
  Toolbar as ToolbarPrimitive,
  ToolbarSeparator as ToolbarSeparatorPrimitive,
} from "@ui-sdk/react/toolbar";
import { cn } from "cn";
import * as React from "react";

function Toolbar({
  className,
  ...props
}: React.ComponentProps<typeof ToolbarPrimitive>) {
  return (
    <ToolbarPrimitive
      className={cn("flex items-center gap-0.5", className)}
      {...props}
    />
  );
}

function ToolbarButton({
  className,
  ...props
}: React.ComponentProps<typeof ToolbarButtonPrimitive>) {
  return (
    <ToolbarButtonPrimitive
      className={cn(
        "inline-flex size-7 shrink-0 items-center justify-center rounded-sm text-[13px] text-soft-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 data-pressed:bg-secondary data-pressed:text-foreground",
        className,
      )}
      {...props}
    />
  );
}

function ToolbarGroup({
  className,
  ...props
}: React.ComponentProps<typeof ToolbarGroupPrimitive>) {
  return (
    <ToolbarGroupPrimitive
      className={cn("flex items-center gap-0.5", className)}
      {...props}
    />
  );
}

function ToolbarSeparator({
  className,
  ...props
}: React.ComponentProps<typeof ToolbarSeparatorPrimitive>) {
  return (
    <ToolbarSeparatorPrimitive
      className={cn("mx-1 h-4 w-px bg-border", className)}
      {...props}
    />
  );
}

export { Toolbar, ToolbarButton, ToolbarGroup, ToolbarSeparator };
