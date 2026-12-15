import type { StoreReview } from "@skateshop/db/reviews";

import { ChevronLeftIcon } from "lucide-react";
import Link from "next/link";

import { formatOrderNumber } from "@/lib/orders";

import { OrderDate } from "../orders/order-date";
import { setReviewHiddenAction } from "./actions";
import { ReviewStars } from "./review-stars";
import { VisibilityButton } from "./visibility-button";

interface ReviewDetailProps {
  storeSlug: string;
  review: StoreReview;
  languageName: string | null;
  now: Date;
}

export function ReviewDetail({
  storeSlug,
  review,
  languageName,
  now,
}: ReviewDetailProps) {
  const basePath = `/dashboard/${storeSlug}`;
  const title = review.productName ?? "Deleted product";
  const isHidden = Boolean(review.hiddenAt);
  const toggle = setReviewHiddenAction.bind(
    null,
    storeSlug,
    review.id,
    !isHidden,
  );

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-border px-4 lg:hidden">
        <Link
          href={`${basePath}/reviews`}
          className="inline-flex min-w-0 items-center gap-1.5 rounded-sm text-[15px]/5 font-medium text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
        >
          <ChevronLeftIcon
            aria-hidden="true"
            className="size-4 shrink-0 text-muted-foreground rtl:rotate-180"
          />
          <span className="truncate">All reviews</span>
        </Link>
      </div>

      <div className="flex min-h-14 shrink-0 items-center justify-between gap-3 border-b border-border px-4 py-2.5 md:px-6">
        <h2 className="truncate text-base/6 font-medium tracking-[-0.012em]">
          {title}
        </h2>
        <VisibilityButton
          isHidden={isHidden}
          action={toggle}
          className="h-8 shrink-0 rounded-md px-3 text-[13px]"
        />
      </div>

      <div className="flex w-full max-w-2xl flex-col gap-5 px-4 pt-4 pb-6 md:px-6 md:py-6">
        {isHidden ? (
          <p className="rounded-lg bg-secondary px-3 py-2.5 text-[13px]/5 text-soft-foreground">
            Hidden from your store. It doesn&apos;t show on the product page or
            count toward its rating.
          </p>
        ) : null}

        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <ReviewStars rating={review.rating} className="[&_svg]:size-4" />
            <span className="text-sm/5 font-medium">{review.rating} / 5</span>
          </div>
          {review.body ? (
            <p className="text-[15px]/6 text-pretty wrap-anywhere whitespace-pre-line text-foreground">
              {review.body}
            </p>
          ) : (
            <p className="text-sm/5 text-muted-foreground">
              Rating only, no written review.
            </p>
          )}
        </div>

        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 border-t border-border pt-5 text-[13px]/5">
          <dt className="text-muted-foreground">Signed as</dt>
          <dd className="truncate">{review.authorName}</dd>
          <dt className="text-muted-foreground">Posted</dt>
          <dd>
            <OrderDate date={review.createdAt} now={now} withTime />
          </dd>
          {languageName ? (
            <>
              <dt className="text-muted-foreground">Language</dt>
              <dd>{languageName}</dd>
            </>
          ) : null}
          <dt className="text-muted-foreground">Product</dt>
          <dd className="truncate">
            {review.productName ? (
              <Link
                href={`${basePath}/products/${review.productId}`}
                className="underline-offset-4 hover:underline"
              >
                {review.productName}
              </Link>
            ) : (
              title
            )}
          </dd>
          <dt className="text-muted-foreground">Order</dt>
          <dd>
            <Link
              href={`${basePath}/orders/${review.orderId}`}
              className="font-mono underline-offset-4 hover:underline"
            >
              {formatOrderNumber(review.orderId)}
            </Link>
          </dd>
        </dl>

        <p className="text-xs/4 text-muted-foreground">
          You can hide a review but not change what the buyer wrote.
        </p>
      </div>
    </div>
  );
}
