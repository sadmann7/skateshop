import type { StoreReview } from "@skateshop/db/reviews";

import { cn } from "@skateshop/ui/lib/utils";
import { ChevronRightIcon, EyeOffIcon } from "lucide-react";
import Link from "next/link";

import { OrderDate } from "../orders/order-date";
import { ReviewStars } from "./review-stars";

interface ReviewsListPaneProps {
  storeSlug: string;
  reviews: StoreReview[];
  selectedReviewId: string | null;
  now: Date;
  hideOnMobile: boolean;
}

export function ReviewsListPane({
  storeSlug,
  reviews,
  selectedReviewId,
  now,
  hideOnMobile,
}: ReviewsListPaneProps) {
  const hiddenCount = reviews.filter((review) => review.hiddenAt).length;

  return (
    <aside
      aria-label="Reviews"
      className={cn(
        "min-h-0 flex-col lg:flex lg:w-80 lg:shrink-0 lg:border-e lg:border-border",
        hideOnMobile ? "hidden" : "flex",
      )}
    >
      <p className="flex h-11 shrink-0 items-center border-b border-border px-4 text-[13px]/5 text-muted-foreground">
        {reviews.length === 1 ? "1 review" : `${reviews.length} reviews`}
        {hiddenCount > 0 ? ` · ${hiddenCount} hidden` : null}
      </p>
      {reviews.length === 0 ? (
        <p className="px-4 py-4 text-[13px]/5 text-muted-foreground">
          No reviews yet. Buyers can rate their items once you ship an order.
        </p>
      ) : (
        <ul className="flex flex-1 flex-col gap-0.5 overflow-y-auto p-2">
          {reviews.map((review) => (
            <li key={review.id}>
              <Link
                href={`/dashboard/${storeSlug}/reviews/${review.id}`}
                aria-current={
                  review.id === selectedReviewId ? "page" : undefined
                }
                className={cn(
                  "flex items-center gap-2 rounded-md px-3 py-2 transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                  review.id === selectedReviewId
                    ? "lg:bg-secondary"
                    : "hover:bg-secondary/60",
                )}
              >
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex min-w-0 items-center justify-between gap-2">
                    <span
                      className={cn(
                        "truncate text-[13px]/5 font-medium",
                        review.hiddenAt
                          ? "text-muted-foreground"
                          : "text-foreground",
                      )}
                    >
                      {review.productName ?? "Deleted product"}
                    </span>
                    {review.hiddenAt ? (
                      <span className="inline-flex h-5 shrink-0 items-center gap-1 rounded-full px-2 text-[11px]/4 font-medium text-soft-foreground ring-1 ring-border ring-inset">
                        <EyeOffIcon aria-hidden="true" className="size-3" />
                        Hidden
                      </span>
                    ) : null}
                  </span>
                  <span className="flex min-w-0 items-center gap-1.5 text-xs/4 text-muted-foreground">
                    <ReviewStars rating={review.rating} />
                    <span className="truncate">
                      {review.authorName} ·{" "}
                      <OrderDate date={review.createdAt} now={now} />
                    </span>
                  </span>
                  {review.body ? (
                    <span className="line-clamp-1 text-xs/4 text-soft-foreground">
                      {review.body}
                    </span>
                  ) : null}
                </span>
                <ChevronRightIcon
                  aria-hidden="true"
                  className="size-4 shrink-0 text-muted-foreground lg:hidden rtl:rotate-180"
                />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </aside>
  );
}
