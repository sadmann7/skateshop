import { cn } from "@skateshop/ui/lib/utils";
import { StarIcon } from "lucide-react";

import type { Translator } from "@/lib/i18n";
import type { Locale } from "@/lib/locales";

interface StarsProps {
  rating: number;
  className?: string;
  starClassName?: string;
}

export function Stars({ rating, className, starClassName }: StarsProps) {
  const fill = `${Math.min(Math.max(rating / 5, 0), 1) * 100}%`;
  const row = (isFilled: boolean) =>
    [1, 2, 3, 4, 5].map((star) => (
      <StarIcon
        key={star}
        strokeWidth={1.5}
        className={cn(
          "size-3.5 shrink-0",
          isFilled
            ? "fill-(--s-foreground) text-(--s-foreground)"
            : "fill-transparent text-(--s-soft)",
          starClassName,
        )}
      />
    ));
  return (
    <span
      aria-hidden="true"
      className={cn("relative inline-flex shrink-0 gap-px", className)}
    >
      {row(false)}
      <span
        className="absolute inset-y-0 inset-s-0 flex gap-px overflow-hidden"
        style={{ width: fill }}
      >
        {row(true)}
      </span>
    </span>
  );
}

export function formatRating(rating: number, locale: Locale) {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(rating);
}

interface RatingSummaryProps {
  rating: { average: number; count: number };
  locale: Locale;
  t: Translator;
  variant?: "card" | "product";
  className?: string;
}

export function RatingSummary({
  rating,
  locale,
  t,
  variant = "card",
  className,
}: RatingSummaryProps) {
  const average = formatRating(rating.average, locale);
  const label = t("store.ratingSummary", {
    rating: average,
    count: rating.count,
  });
  if (variant === "card") {
    return (
      <span
        className={cn(
          "inline-flex items-center gap-1 text-[13px]/5 text-(--s-soft) tabular-nums",
          className,
        )}
      >
        <StarIcon
          aria-hidden="true"
          strokeWidth={1.5}
          className="size-3.5 shrink-0 fill-(--s-foreground) text-(--s-foreground)"
        />
        <span aria-hidden="true">
          <span className="text-(--s-foreground)">{average}</span> (
          {rating.count})
        </span>
        <span className="sr-only">{label}</span>
      </span>
    );
  }
  return (
    <span
      className={cn(
        "inline-flex items-center gap-2 text-[13px]/5 text-(--s-soft) tabular-nums lg:text-sm/5",
        className,
      )}
    >
      <Stars rating={rating.average} />
      <span aria-hidden="true">
        <span className="font-medium text-(--s-foreground)">{average}</span>
        {" · "}
        {t("store.reviewCount", { count: rating.count })}
      </span>
      <span className="sr-only">{label}</span>
    </span>
  );
}
