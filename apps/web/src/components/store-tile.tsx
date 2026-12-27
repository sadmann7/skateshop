import type { OwnerStore } from "@skateshop/db/dashboard";

import { cn } from "@skateshop/ui/lib/utils";
import Image from "next/image";

import {
  accentSwatchClassName,
  getAccentSwatchStyle,
  getStoreBrandInitial,
} from "@/lib/store-branding";

interface StoreTileProps {
  store: Pick<OwnerStore, "name" | "slug" | "logo" | "accentColor">;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const sizeClassNames = {
  sm: "size-6 rounded-md text-xs",
  md: "size-8 rounded-lg text-[0.9375rem]",
  lg: "size-10 rounded-lg text-base",
};

export function StoreTile({ store, size = "md", className }: StoreTileProps) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden leading-none font-semibold select-none after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:ring-1 after:ring-foreground/10 after:ring-inset",
        !store.logo && accentSwatchClassName,
        sizeClassNames[size],
        className,
      )}
      style={store.logo ? undefined : getAccentSwatchStyle(store.accentColor)}
    >
      {store.logo ? (
        <Image
          src={store.logo}
          alt=""
          width={40}
          height={40}
          className="size-full object-cover"
        />
      ) : (
        getStoreBrandInitial(store)
      )}
    </span>
  );
}
