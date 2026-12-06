"use client";

import * as TabsPrimitive from "@ui-sdk/react/tabs";
import { cn } from "cn";
import * as React from "react";

const Tabs = TabsPrimitive.Tabs;

function TabsList({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.TabsList>) {
  return (
    <TabsPrimitive.TabsList
      className={cn(
        "inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-[10px] bg-muted p-[3px]",
        className,
      )}
      {...props}
    />
  );
}

function TabsTab({
  className,
  ...props
}: React.ComponentProps<typeof TabsPrimitive.TabsTab>) {
  return (
    <TabsPrimitive.TabsTab
      className={cn(
        "inline-flex h-[26px] shrink-0 items-center justify-center gap-1.5 rounded-[7px] px-2.5 text-[0.8125rem] leading-4 whitespace-nowrap text-muted-foreground transition-colors outline-none select-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 aria-selected:bg-background aria-selected:font-medium aria-selected:text-foreground aria-selected:shadow-[0_1px_2px_rgb(0_0_0_/_0.06)] dark:aria-selected:shadow-none",
        className,
      )}
      {...props}
    />
  );
}

const TabsPanel = TabsPrimitive.TabsPanel;

export { Tabs, TabsList, TabsPanel, TabsTab };
