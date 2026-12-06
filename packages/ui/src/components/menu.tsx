"use client";

import * as MenuPrimitive from "@ui-sdk/react/menu";
import { cn } from "cn";
import { CheckIcon } from "lucide-react";
import * as React from "react";

const Menu = MenuPrimitive.Menu;

const MenuTrigger = MenuPrimitive.MenuTrigger;

function MenuContent({
  className,
  side = "bottom",
  sideOffset = 6,
  align = "start",
  collisionPadding = 8,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.MenuContent>) {
  return (
    <MenuPrimitive.MenuContent
      side={side}
      sideOffset={sideOffset}
      align={align}
      collisionPadding={collisionPadding}
      className={cn(
        "min-w-52 origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-[10px] border border-border bg-popover p-1 text-popover-foreground shadow-[0_8px_24px_rgb(0_0_0_/_0.08)] transition-[opacity,scale] duration-100 outline-none data-ending-style:scale-97 data-ending-style:opacity-0 data-starting-style:scale-97 data-starting-style:opacity-0 motion-reduce:transition-none dark:shadow-[0_8px_24px_rgb(0_0_0_/_0.35)]",
        className,
      )}
      {...props}
    />
  );
}

function MenuGroup({
  className,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.MenuGroup>) {
  return (
    <MenuPrimitive.MenuGroup
      className={cn("flex flex-col", className)}
      {...props}
    />
  );
}

function MenuGroupLabel({
  className,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.MenuGroupLabel>) {
  return (
    <MenuPrimitive.MenuGroupLabel
      className={cn("px-2 pt-2 pb-1 text-xs text-muted-foreground", className)}
      {...props}
    />
  );
}

function MenuItem({
  className,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.MenuItem>) {
  return (
    <MenuPrimitive.MenuItem
      className={cn(
        "relative flex cursor-default items-center gap-2.5 rounded-md px-2 py-2 text-sm text-foreground outline-none select-none focus:bg-muted data-highlighted:bg-muted data-disabled:pointer-events-none data-disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

function MenuCheckboxItem({
  className,
  children,
  ...props
}: Omit<
  React.ComponentProps<typeof MenuPrimitive.MenuCheckboxItem>,
  "children"
> & { children?: React.ReactNode }) {
  return (
    <MenuPrimitive.MenuCheckboxItem
      className={cn(
        "relative flex cursor-default items-center gap-2.5 rounded-md py-2 ps-2 pe-8 text-sm text-foreground outline-none select-none focus:bg-muted data-highlighted:bg-muted data-disabled:pointer-events-none data-disabled:opacity-50",
        className,
      )}
      {...props}
    >
      {children}
      <MenuPrimitive.MenuItemIndicator className="absolute end-2 flex size-4 items-center justify-center">
        <CheckIcon aria-hidden="true" className="size-4" />
      </MenuPrimitive.MenuItemIndicator>
    </MenuPrimitive.MenuCheckboxItem>
  );
}

function MenuSeparator({
  className,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.MenuSeparator>) {
  return (
    <MenuPrimitive.MenuSeparator
      className={cn("my-1 h-px bg-border", className)}
      {...props}
    />
  );
}

export {
  Menu,
  MenuCheckboxItem,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
};
