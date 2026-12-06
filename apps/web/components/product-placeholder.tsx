import { cn } from "@skateshop/ui/lib/utils";

import { getInitials, getTint } from "@/lib/tint";

interface ProductPlaceholderProps {
  name: string;
  seed: string;
  className?: string;
}

export function ProductPlaceholder({
  name,
  seed,
  className,
}: ProductPlaceholderProps) {
  const tint = getTint(seed);

  return (
    <div
      aria-hidden="true"
      className={cn(
        "absolute inset-0 flex items-center justify-center overflow-hidden select-none",
        tint.surface,
        className,
      )}
    >
      <span
        className={cn(
          "text-[clamp(2.5rem,18cqi,7rem)] leading-none font-extrabold tracking-[-0.04em] opacity-60 font-stretch-expanded",
          tint.ink,
        )}
      >
        {getInitials(name)}
      </span>
    </div>
  );
}
