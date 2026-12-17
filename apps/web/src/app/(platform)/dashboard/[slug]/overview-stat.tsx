import { cn } from "@skateshop/ui/lib/utils";

export const overviewStatAmountClassName =
  "font-mono text-xl leading-7 font-medium tracking-[-0.03em] wrap-anywhere text-foreground tabular-nums sm:text-[1.75rem] sm:leading-8.5";

export const overviewStatsGridClassName =
  "grid grid-cols-2 border-y border-border lg:grid-cols-4";

export const overviewStatCellClassNames = [
  "flex flex-col gap-1.5 py-5 pe-4 sm:pe-6",
  "flex flex-col gap-1.5 border-s border-border py-5 ps-4 sm:px-6",
  "flex flex-col gap-1.5 border-t border-border py-5 pe-4 sm:pe-6 lg:border-s lg:border-t-0 lg:px-6",
  "flex flex-col gap-1.5 border-s border-t border-border py-5 ps-4 sm:px-6 lg:border-t-0 lg:pe-0",
] as const;

interface OverviewStatProps {
  className: string;
  label: string;
  amount: React.ReactNode;
  note: React.ReactNode;
  isPositive?: boolean;
  trend?: React.ReactNode;
}

export function OverviewStat({
  className,
  label,
  amount,
  note,
  isPositive = false,
  trend,
}: OverviewStatProps) {
  return (
    <div className={className}>
      <dt className="text-[0.8125rem] leading-4 text-muted-foreground">
        {label}
      </dt>
      <dd className={overviewStatAmountClassName}>{amount}</dd>
      <dd
        className={cn(
          "text-xs leading-4",
          isPositive
            ? "text-emerald-800 dark:text-emerald-300"
            : "text-muted-foreground",
        )}
      >
        {note}
      </dd>
      {trend ? <dd className="pt-1">{trend}</dd> : null}
    </div>
  );
}
