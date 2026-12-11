import { cn } from "@skateshop/ui/lib/utils";

import { Skeleton } from "../skeleton";

interface SplitEditorSkeletonProps {
  isEditing?: boolean;
  rowCount?: number;
  variant?: "pages" | "blog";
}

export function SplitEditorSkeleton({
  isEditing = false,
  rowCount = 4,
  variant = "pages",
}: SplitEditorSkeletonProps) {
  return (
    <div aria-busy="true" className="flex min-w-0 flex-1 flex-col">
      <div
        aria-hidden="true"
        className="flex min-w-0 flex-1 flex-col lg:flex-row"
      >
        <aside className="hidden w-75 shrink-0 flex-col border-e border-border bg-card lg:flex">
          <div className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-border px-4">
            <Skeleton className="h-5 w-16" />
            <Skeleton className="h-8 w-22 rounded-md" />
          </div>
          <div className="flex flex-1 flex-col gap-0.5 p-2">
            {Array.from({ length: rowCount }).map((_, index) => (
              <div
                key={index}
                className="flex flex-col gap-1 rounded-md px-3 py-2"
              >
                <Skeleton className="h-4 w-36" />
                <Skeleton className="h-3.5 w-28" />
              </div>
            ))}
          </div>
        </aside>

        {!isEditing ? (
          <div className="flex flex-col gap-3 px-4 pt-3 pb-6 lg:hidden">
            <div className="flex flex-col overflow-hidden rounded-lg bg-card shadow-[0_0_0_1px_rgb(0_0_0/8%)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/8%)]">
              <div className="flex items-center justify-between gap-2 p-3">
                <Skeleton className="h-5 w-16" />
                <Skeleton className="h-7 w-22 rounded-md" />
              </div>
              {Array.from({ length: rowCount }).map((_, index) => (
                <div
                  key={index}
                  className="flex min-h-14 items-center gap-2 border-t border-border px-3 py-2"
                >
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <Skeleton className="h-4 w-40" />
                    <Skeleton className="h-3.5 w-32" />
                  </div>
                  <Skeleton className="size-4 shrink-0 rounded-sm" />
                </div>
              ))}
            </div>
            <Skeleton className="h-4 w-72 max-w-full" />
          </div>
        ) : null}

        <div
          className={cn(
            "min-w-0 flex-1 flex-col",
            isEditing ? "flex" : "hidden lg:flex",
          )}
        >
          <div className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-4 md:px-6">
            <Skeleton className="h-5 w-36" />
            <div className="flex items-center gap-2">
              <Skeleton className="h-8 w-20 rounded-md" />
              <Skeleton className="h-8 w-16 rounded-md" />
            </div>
          </div>
          <div className="flex w-full max-w-2xl flex-col gap-5 px-4 pt-4 pb-8 md:px-6 md:py-5">
            <div className="flex h-9 items-center gap-4 border-b border-border">
              <Skeleton className="h-4 w-14" />
              <Skeleton className="h-4 w-16" />
            </div>
            <div className="flex flex-col gap-2">
              <Skeleton className="h-4 w-12" />
              <Skeleton className="h-9 w-full rounded-lg" />
            </div>
            <div className="flex flex-col gap-2">
              <Skeleton className="h-4 w-16" />
              <Skeleton className="h-9 w-full rounded-lg" />
              <Skeleton className="h-4 w-56" />
            </div>
            {variant === "blog" ? (
              <>
                <div className="flex flex-col gap-2">
                  <Skeleton className="h-4 w-24" />
                  <Skeleton className="h-36 w-full rounded-xl" />
                </div>
                <div className="flex flex-col gap-2">
                  <Skeleton className="h-4 w-16" />
                  <Skeleton className="h-20 w-full rounded-lg" />
                </div>
              </>
            ) : null}
            <div className="flex flex-col gap-2">
              <Skeleton className="h-4 w-14" />
              <Skeleton className="h-64 w-full rounded-lg" />
            </div>
            {variant === "blog" ? (
              <div className="flex flex-col gap-4 border-t border-border pt-5">
                <Skeleton className="h-9 w-full rounded-lg" />
                <Skeleton className="h-24 w-full rounded-lg" />
                <Skeleton className="h-24 w-full rounded-lg" />
              </div>
            ) : (
              <div className="flex flex-col gap-4 border-t border-border pt-5">
                <Skeleton className="h-24 w-full rounded-lg" />
                <Skeleton className="h-15 w-full rounded-lg" />
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
