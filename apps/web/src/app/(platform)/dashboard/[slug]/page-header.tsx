import type * as React from "react";

interface PageHeaderProps {
  title?: string;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        {title ? (
          <h1 className="text-2xl leading-7.5 font-semibold tracking-tight text-foreground">
            {title}
          </h1>
        ) : null}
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
