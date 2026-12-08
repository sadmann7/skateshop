"use client";

import { buttonVariants } from "@skateshop/ui/components/button";
import {
  Toolbar,
  ToolbarButton,
  ToolbarLink,
  ToolbarSeparator,
} from "@ui-sdk/react/toolbar";
import { cn } from "cn";
import { XIcon } from "lucide-react";
import * as React from "react";

interface ActionBarProps extends React.ComponentProps<typeof Toolbar> {
  onEscapeKeyDown?: () => void;
}

function ActionBar({
  className,
  onEscapeKeyDown,
  onKeyDown,
  ...props
}: ActionBarProps) {
  return (
    <Toolbar
      data-slot="action-bar"
      className={cn(
        "fixed inset-x-0 bottom-4 z-40 mx-auto flex w-fit max-w-[calc(100%-2rem)] animate-in items-center gap-1 rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-edge-popover duration-150 fade-in-0 slide-in-from-bottom-2 motion-reduce:animate-none print:hidden",
        className,
      )}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (event.defaultPrevented || event.key !== "Escape") return;
        if (!onEscapeKeyDown) return;
        event.preventDefault();
        onEscapeKeyDown();
      }}
      {...props}
    />
  );
}

function ActionBarSelection({
  className,
  ...props
}: React.ComponentProps<"span">) {
  return (
    <span
      data-slot="action-bar-selection"
      className={cn(
        "px-2 text-[0.8125rem] leading-4 font-medium whitespace-nowrap text-foreground tabular-nums",
        className,
      )}
      {...props}
    />
  );
}

function ActionBarSeparator({
  className,
  ...props
}: React.ComponentProps<typeof ToolbarSeparator>) {
  return (
    <ToolbarSeparator
      data-slot="action-bar-separator"
      className={cn("mx-0.5 h-5 w-px shrink-0 bg-border", className)}
      {...props}
    />
  );
}

function ActionBarItem({
  className,
  ...props
}: React.ComponentProps<typeof ToolbarButton>) {
  return (
    <ToolbarButton
      data-slot="action-bar-item"
      className={cn(
        buttonVariants({ variant: "ghost", size: "sm" }),
        "data-disabled:cursor-not-allowed data-disabled:opacity-50 data-disabled:hover:bg-transparent data-disabled:hover:text-inherit dark:data-disabled:hover:bg-transparent",
        className,
      )}
      {...props}
    />
  );
}

function ActionBarLink({
  className,
  ...props
}: React.ComponentProps<typeof ToolbarLink>) {
  return (
    <ToolbarLink
      data-slot="action-bar-link"
      className={cn(
        buttonVariants({ variant: "ghost", size: "sm" }),
        className,
      )}
      {...props}
    />
  );
}

function ActionBarClose({
  className,
  "aria-label": ariaLabel = "Clear selection",
  ...props
}: React.ComponentProps<typeof ToolbarButton>) {
  return (
    <ToolbarButton
      data-slot="action-bar-close"
      aria-label={ariaLabel}
      className={cn(
        buttonVariants({ variant: "ghost", size: "icon-sm" }),
        className,
      )}
      {...props}
    >
      <XIcon aria-hidden="true" />
    </ToolbarButton>
  );
}

export {
  ActionBar,
  ActionBarClose,
  ActionBarItem,
  ActionBarLink,
  ActionBarSelection,
  ActionBarSeparator,
};
