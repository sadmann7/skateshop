import { cn } from "@skateshop/ui/lib/utils";

import { getInitials, getTint } from "@/lib/tint";

interface StoreMarkProps {
  name: string;
  seed: string;
  className?: string;
}

export function StoreMark({ name, seed, className }: StoreMarkProps) {
  const tint = getTint(seed);

  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold tracking-tight font-stretch-expanded",
        tint.surface,
        tint.ink,
        className,
      )}
    >
      {getInitials(name)}
    </span>
  );
}
