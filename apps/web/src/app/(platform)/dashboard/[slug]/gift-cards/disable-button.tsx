"use client";

import { Button } from "@skateshop/ui/components/button";
import { BanIcon, RotateCcwIcon } from "lucide-react";
import * as React from "react";

interface DisableButtonProps {
  isDisabled: boolean;
  action: () => Promise<void>;
}

export function DisableButton({ isDisabled, action }: DisableButtonProps) {
  const [isPending, startTransition] = React.useTransition();
  const Icon = isDisabled ? RotateCcwIcon : BanIcon;

  return (
    <Button
      variant="outline"
      size="sm"
      disabled={isPending}
      focusableWhenDisabled
      onClick={() => startTransition(action)}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {isDisabled
        ? isPending
          ? "Turning on…"
          : "Turn back on"
        : isPending
          ? "Disabling…"
          : "Disable"}
    </Button>
  );
}
