import type * as React from "react";

interface SettingsHeaderProps {
  description: string;
  actions?: React.ReactNode;
}

export function SettingsHeader({ description, actions }: SettingsHeaderProps) {
  return (
    <div className="flex min-h-9 items-start justify-between gap-4 lg:min-h-0">
      <p className="min-w-0 text-sm leading-4.5 text-muted-foreground">
        {description}
      </p>
      {actions ? (
        <div className="flex shrink-0 items-center gap-2 lg:-my-1.75">
          {actions}
        </div>
      ) : null}
    </div>
  );
}
