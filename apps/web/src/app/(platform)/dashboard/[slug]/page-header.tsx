import type * as React from "react";

import { cn } from "@skateshop/ui/lib/utils";

interface PageHeaderProps {
  title: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
  level?: 1 | 2;
  isTitleHidden?: boolean;
}

export function PageHeader({
  title,
  description,
  actions,
  level = 1,
  isTitleHidden = false,
}: PageHeaderProps) {
  const Heading = level === 1 ? "h1" : "h2";
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        <Heading
          className={cn(
            "font-semibold tracking-tight text-foreground",
            level === 1 ? "text-2xl leading-7.5" : "text-lg leading-6",
            isTitleHidden && "sr-only",
          )}
        >
          {title}
        </Heading>
        {description ? (
          <p className="text-sm leading-4.5 text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}
