"use client";

import { Button } from "@skateshop/ui/components/button";
import {
  FileInputItem,
  FileInputItemRemove,
} from "@skateshop/ui/components/file-input";
import {
  Progress,
  ProgressIndicator,
  ProgressTrack,
} from "@skateshop/ui/components/progress";
import { cn } from "@skateshop/ui/lib/utils";
import { RotateCwIcon, XIcon } from "lucide-react";
import Image from "next/image";
import { useEffect, useState } from "react";

import {
  type FileUploadState,
  isFileUploadSettling,
} from "@/lib/use-file-uploads";

interface FileUploadStatusProps {
  state: FileUploadState;
  fileName: string;
  onRetry: () => void;
  className?: string;
}

export function FileUploadStatus({
  state,
  fileName,
  onRetry,
  className,
}: FileUploadStatusProps) {
  if (state.status === "failed") {
    return (
      <div className={cn("flex flex-col items-start gap-1.5", className)}>
        <p role="alert" className="text-xs text-destructive">
          {state.error}
        </p>
        <Button
          type="button"
          variant="outline"
          size="xs"
          onClick={(event) => {
            event.currentTarget
              .closest<HTMLElement>('[role="listitem"]')
              ?.focus();
            onRetry();
          }}
        >
          <RotateCwIcon aria-hidden="true" />
          Retry<span className="sr-only"> {fileName}</span>
        </Button>
      </div>
    );
  }

  const progress = state.status === "saved" ? 100 : state.progress;
  const isSaving = progress >= 100;
  return (
    <Progress
      value={progress}
      aria-label={`Uploading ${fileName}`}
      getValueLabel={(value) => (isSaving ? "Saving" : `${value ?? 0}%`)}
      className={cn("flex flex-col gap-1", className)}
    >
      <span
        aria-hidden="true"
        className="flex justify-between gap-2 text-xs text-muted-foreground"
      >
        <span>{isSaving ? "Saving…" : "Uploading…"}</span>
        <span className="tabular-nums">{progress}%</span>
      </span>
      <ProgressTrack className="h-1 overflow-hidden rounded-full bg-border">
        <ProgressIndicator className="h-full rounded-full bg-foreground transition-[width] duration-200 motion-reduce:transition-none" />
      </ProgressTrack>
    </Progress>
  );
}

export function PendingImagePreview({
  file,
  className,
}: {
  file: File;
  className?: string;
}) {
  const [url, setUrl] = useState<string>();

  useEffect(() => {
    const reader = new FileReader();
    reader.addEventListener("load", () => {
      if (typeof reader.result === "string") setUrl(reader.result);
    });
    reader.readAsDataURL(file);
    return () => reader.abort();
  }, [file]);

  if (!url) return null;
  return (
    <Image
      src={url}
      alt=""
      fill
      unoptimized
      className={cn("object-cover", className)}
    />
  );
}

interface FileUploadRowProps {
  uploads: ReadonlyMap<File, FileUploadState>;
  onRetry: (file: File) => void;
}

export function FileUploadRow({ uploads, onRetry }: FileUploadRowProps) {
  return (
    <FileInputItem className="flex w-full items-center gap-3 rounded-lg border bg-background p-2 outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50">
      {({ file }) => {
        const state = uploads.get(file);
        return (
          <>
            <div className="relative size-10 shrink-0 overflow-hidden rounded-md bg-muted">
              <PendingImagePreview file={file} />
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <p className="truncate text-xs" dir="auto">
                {file.name}
              </p>
              {state ? (
                <FileUploadStatus
                  state={state}
                  fileName={file.name}
                  onRetry={() => onRetry(file)}
                />
              ) : null}
            </div>
            {isFileUploadSettling(state) ? null : (
              <FileInputItemRemove className="flex size-7 shrink-0 items-center justify-center self-start rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none">
                <XIcon aria-hidden="true" className="size-4" />
              </FileInputItemRemove>
            )}
          </>
        );
      }}
    </FileInputItem>
  );
}
