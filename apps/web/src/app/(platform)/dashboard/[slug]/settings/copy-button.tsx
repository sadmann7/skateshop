"use client";

import { Button } from "@skateshop/ui/components/button";
import { CheckIcon, CopyIcon } from "lucide-react";
import { useEffect, useState } from "react";

export function CopyButton({ value, label }: { value: string; label: string }) {
  const [hasCopied, setHasCopied] = useState(false);

  useEffect(() => {
    if (!hasCopied) return;
    const timeout = window.setTimeout(() => setHasCopied(false), 1500);
    return () => window.clearTimeout(timeout);
  }, [hasCopied]);

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon-xs"
      aria-label={hasCopied ? `Copied ${label}` : `Copy ${label}`}
      className="shrink-0 text-muted-foreground"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setHasCopied(true);
        } catch {}
      }}
    >
      {hasCopied ? (
        <CheckIcon aria-hidden="true" className="text-success" />
      ) : (
        <CopyIcon aria-hidden="true" />
      )}
    </Button>
  );
}
