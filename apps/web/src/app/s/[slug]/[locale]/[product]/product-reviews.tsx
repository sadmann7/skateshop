import type { ProductRating } from "@skateshop/db/reviews";

import { formatRating, Stars } from "@/components/product-rating";
import { getTranslator } from "@/lib/i18n";
import { getTextLanguage, type Locale } from "@/lib/locales";
import { getStoreProductReviews, type Storefront } from "@/lib/storefront";

export const productReviewsId = "reviews";

interface ProductReviewsProps {
  storefront: Storefront;
  productId: string;
  rating: ProductRating;
}

export async function ProductReviews({
  storefront,
  productId,
  rating,
}: ProductReviewsProps) {
  const { locale } = storefront;
  const t = getTranslator(locale);
  const reviews = await getStoreProductReviews(storefront.store, productId);
  if (reviews.length === 0) return null;

  return (
    <section
      id={productReviewsId}
      aria-labelledby="product-reviews-heading"
      className="flex scroll-mt-24 flex-col gap-4 px-4 pt-6 lg:max-w-3xl lg:px-0 lg:pt-16"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2
          id="product-reviews-heading"
          className="s-heading text-lg/6 text-(--s-foreground) lg:text-xl/7"
        >
          {t("store.reviewsHeading")}
        </h2>
        <p className="inline-flex items-center gap-2 text-sm/5 text-(--s-soft) tabular-nums">
          <Stars rating={rating.average} />
          <span aria-hidden="true">
            <span className="font-medium text-(--s-foreground)">
              {formatRating(rating.average, locale)}
            </span>
            {" · "}
            {t("store.reviewCount", { count: rating.count })}
          </span>
          <span className="sr-only">
            {t("store.ratingSummary", {
              rating: formatRating(rating.average, locale),
              count: rating.count,
            })}
          </span>
        </p>
      </div>
      <ul className="flex flex-col divide-y divide-(--s-line) border-y border-(--s-line)">
        {reviews.map((review) => (
          <li key={review.id} className="flex flex-col gap-2 py-4 lg:py-5">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-2">
                <Stars rating={review.rating} />
                <span className="sr-only">
                  {t("store.reviewRating", { rating: review.rating })}
                </span>
                <bdi className="text-sm/5 font-medium text-(--s-foreground)">
                  {review.authorName}
                </bdi>
                <span className="text-[13px]/5 text-(--s-soft)">
                  {t("store.reviewVerified")}
                </span>
              </span>
              <time
                dateTime={review.createdAt.toISOString()}
                className="text-[13px]/5 text-(--s-soft) tabular-nums"
              >
                {formatReviewDate(review.createdAt, locale)}
              </time>
            </div>
            {review.body ? (
              <p
                {...getTextLanguage(review.locale, locale)}
                className="text-[15px]/6 text-pretty wrap-anywhere whitespace-pre-line text-(--s-body)"
              >
                {review.body}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

function formatReviewDate(date: Date, locale: Locale) {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(date);
}
