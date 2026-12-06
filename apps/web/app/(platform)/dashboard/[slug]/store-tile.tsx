import { cn } from "@skateshop/ui/lib/utils";

interface StoreTileProps {
  name: string;
  size?: "sm" | "md";
  className?: string;
}

export function StoreTile({ name, size = "md", className }: StoreTileProps) {
  const initial = name.trim().slice(0, 1).toUpperCase() || "S";

  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 items-center justify-center bg-primary font-extrabold text-primary-foreground select-none",
        size === "md"
          ? "size-8 rounded-lg text-[0.9375rem] leading-none"
          : "size-6 rounded-md text-xs leading-none",
        className,
      )}
    >
      {initial}
    </span>
  );
}
