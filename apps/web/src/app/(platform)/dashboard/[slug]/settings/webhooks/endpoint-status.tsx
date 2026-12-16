import { cn } from "@skateshop/ui/lib/utils";

const labels = {
  active: "Active",
  owner: "Off",
  failing: "Off: failing",
} as const;

export function EndpointStatus({
  disabledReason,
}: {
  disabledReason: "owner" | "failing" | null;
}) {
  const state = disabledReason ?? "active";
  return (
    <span className="inline-flex shrink-0 items-center gap-1.5 text-[0.8125rem] leading-4 text-muted-foreground">
      <span
        aria-hidden="true"
        className={cn(
          "size-1.5 rounded-full",
          state === "active"
            ? "bg-success"
            : state === "failing"
              ? "bg-destructive"
              : "bg-muted-foreground",
        )}
      />
      {labels[state]}
    </span>
  );
}
