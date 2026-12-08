import type * as React from "react";

export interface RankedItem {
  key: string;
  label: React.ReactNode;
  detail?: React.ReactNode;
  value: number;
  valueText: string;
  note?: string;
}

interface RankedListProps {
  items: RankedItem[];
  emptyText: string;
}

export function RankedList({ items, emptyText }: RankedListProps) {
  if (items.length === 0) {
    return (
      <p className="border-y border-border py-6 text-sm text-muted-foreground">
        {emptyText}
      </p>
    );
  }

  const max = Math.max(...items.map((item) => item.value), 0);

  return (
    <ol className="flex flex-col border-b border-border">
      {items.map((item) => (
        <li
          key={item.key}
          className="flex flex-col gap-2 border-t border-border py-2.5"
        >
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate text-sm leading-4.5 text-foreground">
              <bdi>{item.label}</bdi>
              {item.detail ? (
                <span className="text-muted-foreground">
                  {" "}
                  <bdi>{item.detail}</bdi>
                </span>
              ) : null}
            </span>
            <span className="shrink-0 font-mono text-[0.8125rem] leading-4 whitespace-nowrap text-foreground tabular-nums">
              <bdi>{item.valueText}</bdi>
              {item.note ? (
                <span className="text-muted-foreground">
                  {" · "}
                  <bdi>{item.note}</bdi>
                </span>
              ) : null}
            </span>
          </div>
          <span
            aria-hidden="true"
            className="block h-1 overflow-hidden rounded-full bg-muted"
          >
            <span
              className="block h-full rounded-full bg-cobalt/80"
              style={{
                width: `${max > 0 ? Math.max(2, (item.value / max) * 100) : 0}%`,
              }}
            />
          </span>
        </li>
      ))}
    </ol>
  );
}
