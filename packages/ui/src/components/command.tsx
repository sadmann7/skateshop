"use client";

import * as CommandPrimitive from "@ui-sdk/react/command";
import { cn } from "cn";
import { SearchIcon } from "lucide-react";
import * as React from "react";

const CommandPage = CommandPrimitive.CommandPage;
const createCommandController = CommandPrimitive.createCommandController;

function Command({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.Command>) {
  return (
    <CommandPrimitive.Command
      className={cn(
        "flex size-full flex-col overflow-hidden bg-popover text-popover-foreground",
        className,
      )}
      {...props}
    />
  );
}

function CommandInput({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.CommandInput>) {
  return (
    <div
      data-slot="command-input-wrapper"
      className="flex h-12 shrink-0 items-center gap-2.5 border-b border-border px-4"
    >
      <SearchIcon
        aria-hidden="true"
        className="size-4 shrink-0 text-muted-foreground"
      />
      <CommandPrimitive.CommandInput
        className={cn(
          "h-full w-full min-w-0 bg-transparent text-base leading-5 tracking-[-0.011em] text-foreground outline-hidden placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50 sm:text-[0.9375rem]",
          className,
        )}
        {...props}
      />
    </div>
  );
}

function CommandList({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.CommandList>) {
  return (
    <CommandPrimitive.CommandList
      className={cn(
        "max-h-[min(24rem,60svh)] scroll-py-2 overflow-x-hidden overflow-y-auto overscroll-contain p-2 outline-none",
        className,
      )}
      {...props}
    />
  );
}

function CommandEmpty({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.CommandEmpty>) {
  return (
    <CommandPrimitive.CommandEmpty
      className={cn(
        "px-4 py-8 text-center text-[0.8125rem] text-muted-foreground not-data-empty:hidden",
        className,
      )}
      {...props}
    />
  );
}

function CommandStatus({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.CommandStatus>) {
  return (
    <CommandPrimitive.CommandStatus
      className={cn("sr-only", className)}
      {...props}
    />
  );
}

function CommandGroup({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.CommandGroup>) {
  return (
    <CommandPrimitive.CommandGroup
      className={cn("flex flex-col not-first:mt-2", className)}
      {...props}
    />
  );
}

function CommandGroupLabel({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.CommandGroupLabel>) {
  return (
    <CommandPrimitive.CommandGroupLabel
      className={cn(
        "flex h-7 items-center px-2 text-xs text-muted-foreground",
        className,
      )}
      {...props}
    />
  );
}

function CommandItem({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.CommandItem>) {
  return (
    <CommandPrimitive.CommandItem
      className={cn(
        "group/command-item relative flex h-9 cursor-default scroll-my-2 items-center gap-2.5 rounded-md px-2 text-[0.8125rem] leading-4.5 text-foreground outline-hidden transition-colors duration-100 select-none data-highlighted:bg-accent data-pending:opacity-70 motion-reduce:transition-none data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
        className,
      )}
      {...props}
    />
  );
}

function CommandItemIcon({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.CommandItemIcon>) {
  return (
    <CommandPrimitive.CommandItemIcon
      className={cn(
        "flex size-4 shrink-0 items-center justify-center text-muted-foreground group-data-highlighted/command-item:text-foreground data-mirror:rtl:-scale-x-100",
        className,
      )}
      {...props}
    />
  );
}

function CommandShortcut({
  className,
  children,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.CommandShortcut>) {
  return (
    <CommandPrimitive.CommandShortcut
      className={cn(
        "ms-auto flex shrink-0 items-center gap-1 font-sans text-xs text-muted-foreground pointer-coarse:hidden",
        className,
      )}
      {...props}
    >
      {children ??
        ((state) =>
          state.text ? (
            <kbd className="flex h-5 min-w-5 items-center justify-center rounded-sm bg-muted px-1 font-sans text-[0.6875rem] leading-none text-soft-foreground ring-1 ring-border ring-inset">
              {state.text}
            </kbd>
          ) : null)}
    </CommandPrimitive.CommandShortcut>
  );
}

function CommandSeparator({
  className,
  ...props
}: React.ComponentProps<typeof CommandPrimitive.CommandSeparator>) {
  return (
    <CommandPrimitive.CommandSeparator
      className={cn("-mx-2 my-2 h-px bg-border", className)}
      {...props}
    />
  );
}

export {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandGroupLabel,
  CommandInput,
  CommandItem,
  CommandItemIcon,
  CommandList,
  CommandPage,
  CommandSeparator,
  CommandShortcut,
  CommandStatus,
  createCommandController,
};
