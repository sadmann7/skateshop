"use client";

import { Button } from "@skateshop/ui/components/button";
import { EyeIcon, EyeOffIcon } from "lucide-react";
import * as React from "react";

interface VisibilityButtonProps {
  isHidden: boolean;
  action: () => Promise<void>;
  className?: string;
}

export function VisibilityButton({
  isHidden,
  action,
  className,
}: VisibilityButtonProps) {
  const [isPending, startTransition] = React.useTransition();
  const Icon = isHidden ? EyeIcon : EyeOffIcon;

  return (
    <Button
      variant="outline"
      disabled={isPending}
      focusableWhenDisabled
      onClick={() => startTransition(action)}
      className={className}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {isHidden
        ? isPending
          ? "Showing…"
          : "Show on store"
        : isPending
          ? "Hiding…"
          : "Hide from store"}
    </Button>
  );
}
