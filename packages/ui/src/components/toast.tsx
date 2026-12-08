"use client";

import type * as React from "react";

import {
  Toast,
  toast,
  ToastDescription,
  ToastRegion,
  ToastTitle,
} from "@ui-sdk/react/toast";
import { cn } from "cn";
import {
  CircleCheckIcon,
  InfoIcon,
  LoaderCircleIcon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react";

function Toaster({
  className,
  ...props
}: Omit<React.ComponentProps<typeof ToastRegion>, "children">) {
  return (
    <ToastRegion
      className={cn(
        "fixed inset-x-4 bottom-4 z-50 h-(--toast-front-height) data-expanded:h-[calc(var(--toast-stack-height)+(var(--toast-count)-1)*0.75rem)] sm:inset-s-auto sm:w-90",
        className,
      )}
      {...props}
    >
      {() => (
        <Toast className="group/toast absolute inset-x-0 bottom-0 z-[calc(100-var(--toast-index))] flex h-(--toast-height) [translate:var(--toast-swipe-x,0px)_calc(var(--y)+var(--toast-swipe-y,0px))] scale-[calc(1-var(--toast-index)*0.05)] items-start gap-2.5 overflow-hidden rounded-xl bg-popover px-4 py-3 text-sm text-popover-foreground shadow-edge-popover transition-[translate,scale,opacity,height] duration-300 select-none [--y:calc(var(--toast-index)*-0.75rem)] not-data-expanded:not-data-front:h-(--toast-front-height) data-ending-style:opacity-0 data-expanded:scale-100 data-expanded:[--y:calc(-1*(var(--toast-offset)+var(--toast-index)*0.75rem))] data-starting-style:transition-none data-starting-style:not-data-front:opacity-0 data-starting-style:data-front:[--y:100%] data-swiping:transition-none motion-reduce:transition-opacity">
          <CircleCheckIcon
            aria-hidden="true"
            className="mt-0.5 hidden size-4 shrink-0 text-success group-data-[type=success]/toast:block"
          />
          <InfoIcon
            aria-hidden="true"
            className="mt-0.5 hidden size-4 shrink-0 text-muted-foreground group-data-[type=info]/toast:block"
          />
          <TriangleAlertIcon
            aria-hidden="true"
            className="mt-0.5 hidden size-4 shrink-0 text-warning group-data-[type=warning]/toast:block"
          />
          <OctagonXIcon
            aria-hidden="true"
            className="mt-0.5 hidden size-4 shrink-0 text-destructive group-data-[type=error]/toast:block"
          />
          <LoaderCircleIcon
            aria-hidden="true"
            className="mt-0.5 hidden size-4 shrink-0 animate-spin text-muted-foreground group-data-[type=loading]/toast:block motion-reduce:animate-none"
          />
          <div className="flex min-w-0 flex-col gap-0.5">
            <ToastTitle className="font-medium" />
            <ToastDescription className="text-muted-foreground empty:hidden" />
          </div>
        </Toast>
      )}
    </ToastRegion>
  );
}

export { toast, Toaster };
