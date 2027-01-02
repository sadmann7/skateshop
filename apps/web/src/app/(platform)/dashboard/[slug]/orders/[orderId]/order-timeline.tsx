import { cn } from "@skateshop/ui/lib/utils";

import { OrderDate } from "../order-date";

export interface OrderTimelineItem {
  id: string;
  time: Date;
  actor: string | null;
  action: string;
  detail?: string | null;
  note?: string;
  tone: "success" | "done" | "muted" | "info";
}

interface OrderTimelineProps {
  items: OrderTimelineItem[];
  now: Date;
}

export function OrderTimeline({ items, now }: OrderTimelineProps) {
  return (
    <ol className="@container relative flex flex-col before:absolute before:inset-y-3 before:inset-s-[0.21875rem] before:w-px before:bg-border">
      {items.map((item) =>
        item.note !== undefined ? (
          <li key={item.id} className="relative flex gap-3 py-1.5">
            <span
              aria-hidden="true"
              className="mt-3.5 size-1.75 shrink-0 rounded-full border border-border bg-background"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-1 rounded-lg border border-border bg-card px-3 py-2.5">
              <p className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-[0.8125rem] leading-4.5">
                <span className="min-w-0">
                  <bdi className="font-medium text-foreground">
                    {item.actor ?? "A team member"}
                  </bdi>{" "}
                  <span className="text-muted-foreground">
                    added a private note
                  </span>
                </span>
                <span className="shrink-0 font-mono text-xs leading-4 text-muted-foreground tabular-nums">
                  <OrderDate date={item.time} now={now} withTime />
                </span>
              </p>
              <p className="text-[0.8125rem] leading-5 wrap-anywhere whitespace-pre-line text-foreground">
                {item.note}
              </p>
            </div>
          </li>
        ) : (
          <li
            key={item.id}
            className="relative flex min-h-7.5 items-baseline gap-3 py-1.5"
          >
            <span
              aria-hidden="true"
              className={cn(
                "size-1.75 shrink-0 -translate-y-px rounded-full ring-4 ring-background",
                item.tone === "success"
                  ? "bg-success"
                  : item.tone === "done"
                    ? "bg-cobalt"
                    : item.tone === "info"
                      ? "bg-neutral-500"
                      : "bg-muted-foreground",
              )}
            />
            <span className="flex min-w-0 flex-1 items-baseline justify-between gap-x-3 gap-y-0.5 @max-sm:flex-col">
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="text-[0.8125rem] leading-4.5 wrap-anywhere text-muted-foreground">
                  {item.actor ? (
                    <>
                      <bdi className="font-medium text-foreground">
                        {item.actor}
                      </bdi>{" "}
                    </>
                  ) : null}
                  <span className={item.actor ? undefined : "text-foreground"}>
                    {item.action}
                  </span>
                </span>
                {item.detail ? (
                  <span className="text-[0.8125rem] leading-4.5 wrap-anywhere whitespace-pre-line text-muted-foreground">
                    {item.detail}
                  </span>
                ) : null}
              </span>
              <span className="shrink-0 font-mono text-xs leading-4 text-muted-foreground tabular-nums">
                <OrderDate date={item.time} now={now} withTime />
              </span>
            </span>
          </li>
        ),
      )}
    </ol>
  );
}
