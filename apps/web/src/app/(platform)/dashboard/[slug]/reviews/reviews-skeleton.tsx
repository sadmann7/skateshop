import { Skeleton } from "../skeleton";

export function ReviewsSkeleton({
  isEditing = false,
}: {
  isEditing?: boolean;
}) {
  return (
    <div
      aria-busy="true"
      className="flex min-h-0 flex-col overflow-hidden rounded-xl border bg-card lg:h-[min(44rem,calc(100svh-11rem))] lg:flex-row"
    >
      <div
        aria-hidden="true"
        className={`${isEditing ? "hidden" : "flex"} flex-col lg:flex lg:w-80 lg:shrink-0 lg:border-e lg:border-border`}
      >
        <div className="flex h-11 items-center border-b border-border px-4">
          <Skeleton className="h-3.5 w-20" />
        </div>
        <div className="flex flex-col gap-0.5 p-2">
          {Array.from({ length: 5 }).map((_, index) => (
            <div
              key={index}
              className="flex flex-col gap-1 rounded-md px-3 py-2"
            >
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-3.5 w-44" />
            </div>
          ))}
        </div>
      </div>
      <div
        aria-hidden="true"
        className={`${isEditing ? "flex" : "hidden lg:flex"} min-w-0 flex-1 flex-col`}
      >
        <div className="flex min-h-14 items-center justify-between gap-3 border-b border-border px-4 md:px-6">
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-8 w-32 rounded-md" />
        </div>
        <div className="flex w-full max-w-2xl flex-col gap-5 px-4 pt-4 pb-6 md:px-6 md:py-6">
          <Skeleton className="h-5 w-28" />
          <Skeleton className="h-20 w-full rounded-lg" />
          <Skeleton className="h-28 w-full rounded-lg" />
        </div>
      </div>
    </div>
  );
}
