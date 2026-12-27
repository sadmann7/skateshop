"use client";

import * as TabsPrimitive from "@ui-sdk/react/tabs";
import { cn } from "cn";
import * as React from "react";

const Tabs = TabsPrimitive.Tabs;

function TabsList({
  className,
  variant = "pill",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.TabsList> & {
  variant?: "pill" | "line";
}) {
  return (
    <TabsPrimitive.TabsList
      className={cn(
        variant === "line"
          ? "flex h-9 w-full max-w-full items-end gap-4 overflow-x-auto border-b border-border"
          : "inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-lg bg-muted p-0.75",
        className,
      )}
      {...props}
    />
  );
}

function TabsTab({
  className,
  variant = "pill",
  ...props
}: React.ComponentProps<typeof TabsPrimitive.TabsTab> & {
  variant?: "pill" | "line";
}) {
  return (
    <TabsPrimitive.TabsTab
      className={cn(
        variant === "line"
          ? "inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 pb-2 text-[0.8125rem] leading-5 whitespace-nowrap text-soft-foreground transition-colors outline-none select-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:-outline-offset-2 focus-visible:ring-inset aria-selected:font-medium aria-selected:text-foreground aria-selected:shadow-[inset_0_-2px_0_0_var(--foreground)]"
          : "inline-flex h-6.5 shrink-0 items-center justify-center gap-1.5 rounded-md px-2.5 text-[0.8125rem] leading-4 whitespace-nowrap text-muted-foreground transition-colors outline-none select-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-selected:bg-background aria-selected:font-medium aria-selected:text-foreground aria-selected:shadow-edge dark:aria-selected:bg-accent",
        className,
      )}
      {...props}
    />
  );
}

const TabsPanel = TabsPrimitive.TabsPanel;

export { Tabs, TabsList, TabsPanel, TabsTab };
