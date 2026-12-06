import { cn } from "@skateshop/ui/lib/utils";

export function LogoMark({ className, ...props }: React.ComponentProps<"svg">) {
  return (
    <svg
      viewBox="0 0 22 22"
      aria-hidden="true"
      className={cn("size-5.5", className)}
      {...props}
    >
      <rect
        x="1"
        y="7"
        width="20"
        height="8"
        rx="4"
        className="fill-foreground"
      />
      <circle cx="6" cy="18.5" r="2" className="fill-coping" />
      <circle cx="16" cy="18.5" r="2" className="fill-coping" />
    </svg>
  );
}
