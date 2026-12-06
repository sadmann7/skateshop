"use client";

import { Button } from "@skateshop/ui/components/button";
import { useEffect, useState } from "react";

interface CopyStoreLinkButtonProps {
  url: string;
  variant?: "default" | "outline";
}

export function CopyStoreLinkButton({
  url,
  variant = "outline",
}: CopyStoreLinkButtonProps) {
  const [status, setStatus] = useState<"idle" | "copied" | "failed">("idle");

  useEffect(() => {
    if (status === "idle") return;
    const timeout = window.setTimeout(() => setStatus("idle"), 2000);
    return () => window.clearTimeout(timeout);
  }, [status]);

  async function onCopy() {
    try {
      const shareUrl = new URL(url, window.location.origin).href;
      await navigator.clipboard.writeText(shareUrl);
      setStatus("copied");
    } catch {
      setStatus("failed");
    }
  }

  return (
    <Button type="button" variant={variant} onClick={onCopy}>
      {status === "copied"
        ? "Link copied"
        : status === "failed"
          ? "Couldn't copy link"
          : "Copy store link"}
    </Button>
  );
}
