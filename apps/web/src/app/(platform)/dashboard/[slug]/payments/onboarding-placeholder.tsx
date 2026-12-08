import { cn } from "@skateshop/ui/lib/utils";

import { Skeleton } from "../skeleton";

export function OnboardingPlaceholder({ className }: { className?: string }) {
  return (
    <div className={cn("relative min-h-68 lg:min-h-52", className)}>
      <Skeleton className="absolute inset-0 rounded-lg" />
      <p
        role="status"
        className="absolute inset-0 flex items-center justify-center px-6 text-center text-[0.8125rem] leading-5 text-muted-foreground"
      >
        Loading Stripe…
      </p>
    </div>
  );
}
