"use client";

import type * as React from "react";

import { Button } from "@skateshop/ui/components/button";
import { cn } from "@skateshop/ui/lib/utils";

interface PublishControlsProps {
  changeCount: number;
  isPending: boolean;
  isPublishDisabled?: boolean;
  onDiscard?: () => void;
  onPublish: () => void;
  children?: React.ReactNode;
}

export function PublishControls({
  changeCount,
  isPending,
  isPublishDisabled = false,
  onDiscard,
  onPublish,
  children,
}: PublishControlsProps) {
  const hasChanges = changeCount > 0;
  const statusText = isPending
    ? "Publishing…"
    : hasChanges
      ? "Unpublished changes"
      : "Published";

  return (
    <>
      <p
        role="status"
        className="me-auto flex min-w-0 items-center gap-2 text-[13px]/5 text-soft-foreground md:me-0"
      >
        <span
          aria-hidden="true"
          className={cn(
            "size-2 shrink-0 rounded-full",
            hasChanges || isPending ? "bg-warning" : "bg-success",
          )}
        />
        <span className="truncate">{statusText}</span>
      </p>
      {children}
      {onDiscard ? (
        <Button
          type="button"
          variant="outline"
          disabled={!hasChanges || isPending}
          onClick={onDiscard}
          className="h-8 rounded-md px-3 text-[13px]"
        >
          Discard
        </Button>
      ) : null}
      <Button
        type="button"
        aria-label={
          hasChanges && !isPending
            ? `Publish ${changeCount} ${changeCount === 1 ? "change" : "changes"}`
            : undefined
        }
        disabled={!hasChanges || isPending || isPublishDisabled}
        onClick={onPublish}
        className="h-8 rounded-md px-3 text-[13px] tabular-nums"
      >
        {isPending
          ? "Publishing…"
          : hasChanges
            ? `Publish (${changeCount})`
            : "Publish"}
      </Button>
    </>
  );
}
