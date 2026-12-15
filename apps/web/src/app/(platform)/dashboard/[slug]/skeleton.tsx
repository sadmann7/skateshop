import { cn } from "@skateshop/ui/lib/utils";

export function Skeleton({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "block rounded-md bg-muted motion-safe:animate-pulse",
        className,
      )}
    />
  );
}

export function AccountMenuSkeleton() {
  return (
    <div className="flex h-11 items-center gap-2.5 px-2">
      <Skeleton className="size-7 shrink-0 rounded-full" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <Skeleton className="h-3 w-24" />
        <Skeleton className="h-3 w-32" />
      </div>
    </div>
  );
}
