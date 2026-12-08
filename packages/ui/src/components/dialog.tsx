"use client";

import * as DialogPrimitive from "@ui-sdk/react/dialog";
import { cn } from "cn";
import * as React from "react";

const Dialog = DialogPrimitive.Dialog;
const DialogTrigger = DialogPrimitive.DialogTrigger;
const DialogClose = DialogPrimitive.DialogClose;
const DialogTitle = DialogPrimitive.DialogTitle;
const DialogDescription = DialogPrimitive.DialogDescription;
const createDialogController = DialogPrimitive.createDialogController;

function DialogBackdrop({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.DialogBackdrop>) {
  return (
    <DialogPrimitive.DialogBackdrop
      className={cn(
        "fixed inset-0 bg-black/40 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none",
        className,
      )}
      {...props}
    />
  );
}

function DialogContent({
  className,
  ...props
}: React.ComponentProps<typeof DialogPrimitive.DialogContent>) {
  return (
    <DialogPrimitive.DialogContent
      className={cn(
        "transition-opacity duration-150 outline-none data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none",
        className,
      )}
      {...props}
    />
  );
}

export {
  createDialogController,
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
};
