import { buttonVariants } from "@skateshop/ui/components/button";
import {
  FileInputDropzone as FileInputDropzonePrimitive,
  FileInputTrigger as FileInputTriggerPrimitive,
} from "@ui-sdk/react/file-input";
import { cn } from "cn";
import * as React from "react";

function FileInputDropzone({
  className,
  ...props
}: React.ComponentProps<typeof FileInputDropzonePrimitive>) {
  return (
    <FileInputDropzonePrimitive
      className={cn(
        "flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed bg-card p-6 text-center text-sm transition-colors data-drag-accept:border-primary data-drag-accept:bg-muted data-drag-reject:border-destructive data-drag-reject:bg-destructive/5 data-disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

function FileInputTrigger({
  className,
  ...props
}: React.ComponentProps<typeof FileInputTriggerPrimitive>) {
  return (
    <FileInputTriggerPrimitive
      className={cn(buttonVariants({ variant: "outline" }), className)}
      {...props}
    />
  );
}

export {
  FileInput,
  FileInputItem,
  FileInputItemRemove,
  FileInputList,
} from "@ui-sdk/react/file-input";
export type { FileRejection } from "@ui-sdk/react/file-input";
export { FileInputDropzone, FileInputTrigger };
