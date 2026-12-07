import { Skeleton } from "../skeleton";

export function ProductEditorSkeleton() {
  return (
    <div className="flex flex-col">
      <div className="-mx-4 -mt-5 border-b border-border px-4 sm:-mx-6 sm:px-6 md:-mx-10 md:-mt-7 md:px-10">
        <div className="mx-auto flex max-w-5xl items-end justify-between gap-3 py-3 md:py-4">
          <div className="flex flex-col gap-1.5">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-7 w-48" />
          </div>
          <Skeleton className="h-9 w-36 rounded-lg" />
        </div>
      </div>
      <div className="mx-auto grid w-full max-w-5xl gap-10 pt-6 md:pt-8 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-x-12">
        <div className="flex flex-col gap-5">
          <Skeleton className="h-15 rounded-lg" />
          <Skeleton className="h-44 rounded-lg" />
          <Skeleton className="h-48 rounded-xl" />
        </div>
        <div className="flex flex-col gap-5">
          <Skeleton className="h-36 rounded-xl" />
          <Skeleton className="h-20 rounded-lg" />
        </div>
      </div>
    </div>
  );
}
