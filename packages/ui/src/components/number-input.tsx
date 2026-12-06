"use client";

import {
  NumberInputControl as NumberInputControlPrimitive,
  NumberInputDecrement as NumberInputDecrementPrimitive,
  NumberInputGroup as NumberInputGroupPrimitive,
  NumberInputIncrement as NumberInputIncrementPrimitive,
  NumberInput as NumberInputPrimitive,
} from "@ui-sdk/react/number-input";
import { cn } from "cn";
import { MinusIcon, PlusIcon } from "lucide-react";
import * as React from "react";

function NumberInput(props: React.ComponentProps<typeof NumberInputPrimitive>) {
  return <NumberInputPrimitive {...props} />;
}

function NumberInputGroup({
  className,
  ...props
}: React.ComponentProps<typeof NumberInputGroupPrimitive>) {
  return (
    <NumberInputGroupPrimitive
      className={cn(
        "inline-flex h-9 items-center rounded-lg border border-input bg-background transition-[color,box-shadow] focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30 data-disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

function NumberInputControl({
  className,
  ...props
}: React.ComponentProps<typeof NumberInputControlPrimitive>) {
  return (
    <NumberInputControlPrimitive
      className={cn(
        "h-full w-10 min-w-0 bg-transparent text-center text-sm font-medium tabular-nums outline-none",
        className,
      )}
      {...props}
    />
  );
}

const stepClassName =
  "flex size-9 shrink-0 items-center justify-center text-muted-foreground transition-colors outline-none hover:text-foreground data-disabled:pointer-events-none data-disabled:opacity-40 [&_svg]:pointer-events-none [&_svg]:size-4";

function NumberInputDecrement({
  className,
  children,
  ...props
}: React.ComponentProps<typeof NumberInputDecrementPrimitive>) {
  return (
    <NumberInputDecrementPrimitive
      className={cn(stepClassName, "rounded-s-lg", className)}
      {...props}
    >
      {children ?? <MinusIcon aria-hidden="true" />}
    </NumberInputDecrementPrimitive>
  );
}

function NumberInputIncrement({
  className,
  children,
  ...props
}: React.ComponentProps<typeof NumberInputIncrementPrimitive>) {
  return (
    <NumberInputIncrementPrimitive
      className={cn(stepClassName, "rounded-e-lg", className)}
      {...props}
    >
      {children ?? <PlusIcon aria-hidden="true" />}
    </NumberInputIncrementPrimitive>
  );
}

export {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
};
