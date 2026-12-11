import { Skeleton } from "../skeleton";

export function ProductEditorSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col">
      <div className="sticky top-14 z-10 -mx-4 -mt-5 border-b border-border bg-background/90 px-4 sm:-mx-6 sm:px-6 md:top-0 md:-mx-10 md:-mt-7 md:px-10">
        <div className="mx-auto flex h-12 max-w-5xl items-center gap-2">
          <div className="flex min-w-0 flex-1 items-center gap-1.5">
            <Skeleton className="h-4 w-14" />
            <Skeleton className="h-4 w-36" />
          </div>
          <Skeleton className="hidden h-4 w-28 sm:block" />
          <Skeleton className="h-8 w-17 rounded-md" />
          <Skeleton className="h-8 w-16 rounded-md md:w-20" />
          <Skeleton className="size-8 rounded-md" />
        </div>
      </div>
      <div className="mx-auto grid w-full max-w-5xl gap-8 pt-6 md:pt-8 lg:grid-cols-[minmax(0,1fr)_16rem] lg:gap-0">
        <div className="flex min-w-0 flex-col gap-8 lg:pe-10">
          <div className="flex flex-col gap-6">
            <div className="flex flex-col gap-2">
              <Skeleton className="h-9 w-48 rounded-lg" />
              <Skeleton className="h-4.5 w-80 max-w-full" />
            </div>
            <div className="flex flex-col gap-5">
              <div className="flex flex-col gap-2">
                <Skeleton className="h-4 w-16" />
                <Skeleton className="h-9 w-full rounded-lg" />
              </div>
              <div className="flex flex-col gap-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-36 w-full rounded-lg" />
              </div>
              <div className="flex flex-col gap-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-9 w-full rounded-lg" />
                <Skeleton className="h-4 w-64" />
              </div>
              <Skeleton className="h-36 w-full rounded-xl" />
            </div>
          </div>
          <div className="flex flex-col gap-3">
            <div className="flex h-7.5 items-center border-b border-border">
              <Skeleton className="h-4 w-16" />
            </div>
            <Skeleton className="h-64 w-full rounded-xl sm:h-52" />
          </div>
          <div className="flex flex-col gap-3">
            <div className="flex h-7.5 items-center border-b border-border">
              <Skeleton className="h-4 w-20" />
            </div>
            <Skeleton className="h-140 w-full rounded-xl sm:h-116" />
          </div>
        </div>
        <aside
          aria-hidden="true"
          className="flex flex-col gap-6 border-t border-border pt-6 lg:border-s lg:border-t-0 lg:ps-6 lg:pt-0"
        >
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-14" />
            <Skeleton className="h-9 w-full rounded-lg" />
          </div>
          <div className="flex flex-col gap-2.5">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-5 w-32" />
            <Skeleton className="h-5 w-28" />
            <Skeleton className="h-5 w-36" />
            <Skeleton className="h-5 w-28" />
          </div>
          <div className="flex flex-col gap-2 border-t border-border pt-5">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-4.5 w-32" />
          </div>
        </aside>
      </div>
    </div>
  );
}

export function CollectionEditorSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col">
      <div className="sticky top-14 z-10 -mx-4 -mt-5 border-b border-border bg-background/90 px-4 sm:-mx-6 sm:px-6 md:top-0 md:-mx-10 md:-mt-7 md:px-10">
        <div className="mx-auto flex max-w-5xl items-center gap-3 py-3 md:py-4">
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <div className="flex h-5 items-center">
              <Skeleton className="h-3.5 w-24" />
            </div>
            <Skeleton className="h-7 w-48 md:h-7.5" />
          </div>
          <Skeleton className="hidden h-4 w-28 sm:block" />
          <Skeleton className="h-9 w-20 rounded-lg" />
          <Skeleton className="h-9 w-18 rounded-lg md:w-22" />
        </div>
      </div>
      <div className="mx-auto grid w-full max-w-5xl gap-10 pt-6 md:pt-8 lg:grid-cols-[minmax(0,1fr)_18rem] lg:gap-x-12">
        <div className="flex min-w-0 flex-col gap-6">
          <div className="flex flex-col gap-2">
            <Skeleton className="h-9 w-48 rounded-lg" />
            <Skeleton className="h-4.5 w-80 max-w-full" />
          </div>
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-16" />
            <Skeleton className="h-9 w-full rounded-lg" />
          </div>
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-24 w-full rounded-lg" />
          </div>
          <div className="flex flex-col gap-2">
            <Skeleton className="h-4 w-24" />
            <Skeleton className="h-9 w-full rounded-lg" />
            <Skeleton className="h-4 w-64" />
          </div>
          <Skeleton className="h-72 w-full rounded-xl" />
        </div>
        <div className="flex flex-col gap-5">
          <Skeleton className="h-32 w-full rounded-xl" />
          <Skeleton className="h-28 w-full rounded-xl" />
        </div>
      </div>
    </div>
  );
}
