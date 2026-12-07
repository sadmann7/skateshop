import { cn } from "@skateshop/ui/lib/utils";
import { LockIcon } from "lucide-react";

export function BrowserFrame({
  address,
  label,
  className,
  children,
  ...props
}: React.ComponentProps<"figure"> & { address: string; label: string }) {
  return (
    <figure
      className={cn(
        "relative overflow-hidden rounded-xl bg-card shadow-edge-popover after:pointer-events-none after:absolute after:inset-0 after:rounded-[inherit] after:shadow-[inset_0_0_0_1px_var(--border)]",
        className,
      )}
      {...props}
    >
      <div
        aria-hidden="true"
        dir="ltr"
        className="grid h-10 grid-cols-[1fr_auto_1fr] items-center border-b px-3.5"
      >
        <div className="flex gap-1.5">
          <span className="size-2.5 rounded-full bg-muted-foreground/25" />
          <span className="size-2.5 rounded-full bg-muted-foreground/25" />
          <span className="size-2.5 rounded-full bg-muted-foreground/25" />
        </div>
        <div className="flex h-6 min-w-0 items-center gap-1.5 rounded-md bg-muted px-2.5 text-xs text-muted-foreground sm:min-w-64 sm:justify-center">
          <LockIcon aria-hidden="true" className="size-3 shrink-0" />
          <span className="truncate">{address}</span>
        </div>
      </div>
      <div aria-hidden="true">{children}</div>
      <figcaption className="sr-only">{label}</figcaption>
    </figure>
  );
}
