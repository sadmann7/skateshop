"use client";

import { cn } from "@skateshop/ui/lib/utils";

import { getStoreBrandInitial } from "@/lib/store-branding";

import { useLandingStore } from "./landing-store";

export function LandingStoreTile({ className }: { className?: string }) {
  const { storeName, slug } = useLandingStore();
  return (
    <span
      aria-hidden="true"
      className={cn(
        "landing-accent landing-edge flex items-center justify-center font-semibold",
        className,
      )}
    >
      {getStoreBrandInitial({ name: storeName, slug })}
    </span>
  );
}
