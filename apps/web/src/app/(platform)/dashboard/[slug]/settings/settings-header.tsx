import type * as React from "react";

interface SettingsHeaderProps {
  title?: string;
  description: string;
  actions?: React.ReactNode;
}

export function SettingsHeader({
  title,
  description,
  actions,
}: SettingsHeaderProps) {
  if (title) {
    return (
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg leading-6 font-semibold tracking-tight text-foreground">
            {title}
          </h2>
          {actions ? <div className="-my-1 shrink-0">{actions}</div> : null}
        </div>
        <p className="text-sm leading-4.5 text-muted-foreground">
          {description}
        </p>
      </div>
    );
  }

  return (
    <div className="flex min-h-9 items-start justify-between gap-4 lg:min-h-0">
      <p className="min-w-0 text-sm leading-4.5 text-muted-foreground">
        {description}
      </p>
      {actions ? <div className="shrink-0 lg:-my-1.75">{actions}</div> : null}
    </div>
  );
}
