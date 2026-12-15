import { cn } from "@skateshop/ui/lib/utils";
import { StarIcon } from "lucide-react";

export function ReviewStars({
  rating,
  className,
}: {
  rating: number;
  className?: string;
}) {
  return (
    <span
      className={cn("relative inline-flex shrink-0 items-center", className)}
    >
      <span aria-hidden="true" className="inline-flex gap-px">
        {[1, 2, 3, 4, 5].map((star) => (
          <StarIcon
            key={star}
            strokeWidth={1.5}
            className={cn(
              "size-3 shrink-0",
              star <= rating
                ? "fill-foreground text-foreground"
                : "fill-transparent text-muted-foreground",
            )}
          />
        ))}
      </span>
      <span className="sr-only">{rating} out of 5</span>
    </span>
  );
}
