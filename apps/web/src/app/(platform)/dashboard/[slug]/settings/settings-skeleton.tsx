import { Skeleton } from "../skeleton";

export function SettingsSectionSkeleton({
  bodyHeight,
}: {
  bodyHeight: string;
}) {
  return (
    <div
      aria-busy="true"
      className="overflow-hidden rounded-xl border border-border bg-card"
    >
      <div className="flex flex-col gap-0.5 border-b border-border px-5 py-4">
        <div className="flex h-4.5 items-center">
          <Skeleton className="h-3.5 w-28" />
        </div>
        <div className="flex h-4.5 items-center">
          <Skeleton className="h-3.5 w-72 max-w-full" />
        </div>
      </div>
      <div className="p-5">
        <Skeleton className={`w-full rounded-lg ${bodyHeight}`} />
      </div>
    </div>
  );
}
