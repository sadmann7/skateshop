"use client";

import * as MenuPrimitive from "@ui-sdk/react/menu";
import { cn } from "cn";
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
        "min-w-52 origin-(--transform-origin) overflow-x-hidden overflow-y-auto rounded-xl bg-popover p-1 text-popover-foreground shadow-edge-popover transition-[opacity,scale] duration-100 outline-none data-ending-style:scale-97 data-ending-style:opacity-0 data-starting-style:scale-97 data-starting-style:opacity-0 motion-reduce:transition-none",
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

const menuItemClassName =
  "relative flex cursor-default items-center gap-2.5 rounded-md px-2 py-2 text-sm text-foreground outline-none select-none focus:bg-muted data-highlighted:bg-muted data-disabled:pointer-events-none data-disabled:opacity-50";

function MenuItem({
  className,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.MenuItem>) {
  return (
    <MenuPrimitive.MenuItem
      className={cn(menuItemClassName, className)}
      {...props}
    />
  );
}

const MenuRadioGroup = MenuPrimitive.MenuRadioGroup;

function MenuRadioItem({
  className,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.MenuRadioItem>) {
  return (
    <MenuPrimitive.MenuRadioItem
      className={cn(menuItemClassName, className)}
      {...props}
    />
  );
}

function MenuItemIndicator({
  className,
  ...props
}: React.ComponentProps<typeof MenuPrimitive.MenuItemIndicator>) {
  return (
    <MenuPrimitive.MenuItemIndicator
      className={cn(
        "ms-auto flex size-4 items-center justify-center [&_svg]:size-4",
        className,
      )}
      {...props}
    />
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
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuItemIndicator,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
};
