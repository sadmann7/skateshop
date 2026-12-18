import { getStoreReview, listStoreReviews } from "@skateshop/db/reviews";
import { notFound } from "next/navigation";

import { getDb } from "@/lib/db";
import { getLanguageName } from "@/lib/format";
import { isProductId } from "@/lib/product-id";
import { requireStoreAccess } from "@/lib/store-access";

import { ReviewDetail } from "./review-detail";
import { ReviewsListPane } from "./reviews-list-pane";

interface ReviewsViewProps {
  slug: string;
  reviewId: string | null;
}

export async function ReviewsView({ slug, reviewId }: ReviewsViewProps) {
  if (reviewId !== null && !isProductId(reviewId)) notFound();
  const store = await requireStoreAccess(slug, "reviews");
  const db = await getDb();
  const reviews = await listStoreReviews(db, store.id);
  const openReview = reviewId
    ? await getStoreReview(db, store.id, reviewId)
    : reviews[0];
  if (reviewId && !openReview) notFound();
  const now = new Date();
  const isEditing = reviewId !== null;

  return (
    <div className="flex min-h-0 flex-col overflow-hidden rounded-xl border bg-card lg:h-[min(44rem,calc(100svh-11rem))] lg:flex-row">
      <ReviewsListPane
        storeSlug={slug}
        reviews={reviews}
        selectedReviewId={openReview?.id ?? null}
        now={now}
        hideOnMobile={isEditing}
      />
      {openReview ? (
        <div
          className={
            isEditing
              ? "flex min-h-0 min-w-0 flex-1 overflow-y-auto"
              : "hidden min-h-0 min-w-0 flex-1 overflow-y-auto lg:flex"
          }
        >
          <ReviewDetail
            storeSlug={slug}
            review={openReview}
            languageName={
              store.locales.length > 1
                ? (getLanguageName(openReview.locale) ?? null)
                : null
            }
            now={now}
          />
        </div>
      ) : (
        <div className="hidden flex-1 flex-col items-start justify-center gap-2 p-10 lg:flex">
          <h1 className="text-base/6 font-medium">No reviews yet</h1>
          <p className="max-w-md text-sm/5 text-muted-foreground">
            Once you ship an order, its buyer can rate each item from their
            order page or the shipped email. Reviews show on your product pages,
            and you can hide any of them here.
          </p>
        </div>
      )}
    </div>
  );
}
