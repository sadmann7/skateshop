import type { Metadata } from "next";

import {
  type BuyerOrder,
  getOrderByStatusToken,
  type OrderStatusEntry,
} from "@skateshop/db/order-status";
import { Main } from "@skateshop/ui/components/main";
import { Skeleton } from "@skateshop/ui/components/skeleton";
import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import {
  ArrowUpRightIcon,
  CircleCheckIcon,
  CircleXIcon,
  ClockIcon,
  RotateCcwIcon,
  TruckIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { type ReactNode, Suspense } from "react";

import type { Locale } from "@/lib/locales";
import type { Storefront } from "@/lib/storefront";

import { BuyAgainButton } from "@/components/buy-again-button";
import { Stars } from "@/components/product-rating";
import { StoreHeader } from "@/components/store-header";
import { VariantName } from "@/components/variant-name";
import { getCurrentStorefront } from "@/lib/current-storefront";
import { getDb } from "@/lib/db";
import { formatPrice, isolate } from "@/lib/format";
import { getTranslator, type Translator } from "@/lib/i18n";
import {
  formatOrderNumber,
  getOrderStatusPath,
  orderReviewsAnchor,
} from "@/lib/orders";
import { getTaxBehavior } from "@/lib/tax";
import { getTrackingLink } from "@/lib/tracking";

import { ReviewForm } from "./review-form";

type OrderStatusPageProps = PageProps<"/s/[slug]/[locale]/orders/[token]">;

type BuyerStatus =
  | "pending"
  | "paid"
  | "shipped"
  | "expired"
  | "canceled"
  | "refunded";

export async function generateMetadata(): Promise<Metadata> {
  const storefront = await getCurrentStorefront();
  if (!storefront) return {};

  const t = getTranslator(storefront.locale);
  return {
    title: t("orderStatus.summary"),
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

const orderStatusMainClassName =
  "mx-auto flex w-full max-w-140 flex-1 flex-col gap-6 bg-(--s-background) px-4 pt-10 pb-12 lg:max-w-164 lg:gap-8 lg:px-12 lg:pt-20 lg:pb-30";
const orderSummaryCardClassName =
  "flex flex-col rounded-(--s-radius-tile) bg-(--s-subtle) px-3.5 pt-1 shadow-(--s-panel-ring) lg:px-6 lg:py-2";

export default async function OrderStatusPage({
  params,
}: OrderStatusPageProps) {
  const storefront = await getCurrentStorefront();
  if (!storefront) notFound();

  return (
    <>
      <StoreHeader storefront={storefront} alternates={{}} />
      <Suspense fallback={<OrderStatusSkeleton />}>
        <OrderStatus storefront={storefront} params={params} />
      </Suspense>
    </>
  );
}

function OrderStatusSkeleton() {
  return (
    <Main
      id={MAIN_CONTENT_ID}
      aria-busy="true"
      className={orderStatusMainClassName}
    >
      <div aria-hidden="true" className="flex flex-col gap-3.5">
        <Skeleton className="size-6 rounded-full lg:size-8" />
        <div className="flex flex-col gap-2">
          <Skeleton className="h-5 w-48 rounded-(--s-radius-badge)" />
          <Skeleton className="h-8.5 w-60 rounded-(--s-radius-badge) lg:h-10 lg:w-72" />
          <Skeleton className="h-5.5 w-64 rounded-(--s-radius-badge) lg:h-6 rtl:lg:h-7" />
        </div>
      </div>

      <div
        aria-hidden="true"
        className="flex flex-col gap-0.5 rounded-(--s-radius-tile) bg-(--s-subtle) px-3.5 py-3 shadow-(--s-panel-ring) lg:px-6 lg:py-4"
      >
        <Skeleton className="h-5 w-28 rounded-(--s-radius-badge)" />
        <Skeleton className="h-6 w-40 rounded-(--s-radius-badge)" />
      </div>

      <div aria-hidden="true" className="flex flex-col gap-3">
        <Skeleton className="h-5 w-24 rounded-(--s-radius-badge)" />
        <div className="flex flex-col">
          {[0, 1, 2].map((index) => (
            <div key={index} className="flex gap-3 pb-4 last:pb-0">
              <Skeleton className="mt-1.5 size-2 shrink-0 rounded-full" />
              <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
                <Skeleton className="h-5.25 w-36 rounded-(--s-radius-badge)" />
                <Skeleton className="h-5 w-20 rounded-(--s-radius-badge)" />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div aria-hidden="true" className={orderSummaryCardClassName}>
        <div className="flex items-center justify-between gap-3 py-2.5 lg:py-3">
          <div className="flex min-w-0 items-center gap-3">
            <Skeleton className="size-10 shrink-0 rounded-(--s-radius-badge)" />
            <div className="flex flex-col gap-1">
              <Skeleton className="h-4.5 w-28 rounded-(--s-radius-badge)" />
              <Skeleton className="h-4.5 w-20 rounded-(--s-radius-badge)" />
            </div>
          </div>
          <Skeleton className="h-5 w-14 shrink-0 rounded-(--s-radius-badge)" />
        </div>
        <div className="flex items-baseline justify-between gap-3 border-t border-(--s-line) py-2.5 lg:py-3">
          <Skeleton className="h-5 w-16 rounded-(--s-radius-badge)" />
          <Skeleton className="h-5 w-14 rounded-(--s-radius-badge)" />
        </div>
        <div className="flex items-baseline justify-between gap-3 border-t border-(--s-line) py-2.5 lg:py-3">
          <Skeleton className="h-5 w-36 rounded-(--s-radius-badge)" />
          <Skeleton className="h-5 w-12 rounded-(--s-radius-badge)" />
        </div>
        <div className="flex items-baseline justify-between gap-3 border-t border-(--s-line) py-3">
          <Skeleton className="h-5 w-14 rounded-(--s-radius-badge) lg:h-6" />
          <Skeleton className="h-5 w-16 rounded-(--s-radius-badge) lg:h-6" />
        </div>
      </div>

      <div aria-hidden="true" className="flex items-center gap-5">
        <Skeleton className="h-9 w-23 rounded-(--s-radius-button)" />
        <Skeleton className="h-5 w-28 rounded-(--s-radius-badge)" />
      </div>
    </Main>
  );
}

function getBuyerStatus(order: BuyerOrder): BuyerStatus {
  if (order.status === "canceled") return order.paidAt ? "canceled" : "expired";
  if (order.status === "fulfilled") return "shipped";
  return order.status;
}

async function OrderStatus({
  storefront,
  params,
}: Pick<OrderStatusPageProps, "params"> & { storefront: Storefront }) {
  const { token, locale: localeSegment } = await params;
  const db = await getDb();
  const order = await getOrderByStatusToken(db, storefront.store.id, token);
  if (!order) notFound();

  const { locale } = storefront;
  const orderLocale = storefront.locales.find(
    (offered) => offered === order.locale,
  );
  if (
    orderLocale &&
    orderLocale !== locale &&
    locale === storefront.store.defaultLocale &&
    !storefront.isDefaultLocalePrefixed
  ) {
    redirect(storefront.href(getOrderStatusPath(token), orderLocale));
  }
  const t = getTranslator(locale);
  const price = (amount: number) => formatPrice(amount, order.currency, locale);
  const status = getBuyerStatus(order);
  const number = formatOrderNumber(order.id);

  return (
    <Main id={MAIN_CONTENT_ID} className={orderStatusMainClassName}>
      <div className="flex flex-col gap-3.5">
        <StatusIcon status={status} />
        <div className="flex flex-col gap-2">
          <p className="text-[13px]/5 text-(--s-soft)">
            {t("orderStatus.orderNumber", { number: isolate(number) })}
            {" · "}
            {t("orderStatus.placedOn", {
              date: formatDate(order.createdAt, locale),
            })}
          </p>
          <h1 className="s-heading text-[28px]/8.5 text-balance text-(--s-foreground) lg:text-[32px]/10">
            {t(`orderStatus.status.${status}.title`)}
          </h1>
          <p className="text-[15px]/5.5 text-pretty text-(--s-body) lg:text-base/6 rtl:lg:leading-7">
            {status === "canceled" &&
            order.total === 0 &&
            order.giftCardTotal > 0
              ? t("orderStatus.status.canceled.bodyGiftCard", {
                  amount: isolate(price(order.giftCardTotal)),
                })
              : t(`orderStatus.status.${status}.body`)}
          </p>
        </div>
      </div>

      {order.trackingNumber && status !== "expired" ? (
        <div className="flex flex-col gap-0.5 rounded-(--s-radius-tile) bg-(--s-subtle) px-3.5 py-3 shadow-(--s-panel-ring) lg:px-6 lg:py-4">
          <span className="text-[13px]/5 text-(--s-soft)">
            {t("orderStatus.tracking")}
          </span>
          <TrackingNumber
            trackingNumber={order.trackingNumber}
            storeCountry={storefront.store.country}
          />
        </div>
      ) : null}

      {status === "shipped" ? (
        <OrderReviews
          order={order}
          token={token}
          storefront={storefront}
          t={t}
        />
      ) : null}

      <section aria-labelledby="order-history" className="flex flex-col gap-3">
        <h2
          id="order-history"
          className="text-sm/5 font-semibold text-(--s-foreground)"
        >
          {t("orderStatus.history")}
        </h2>
        <ol className="flex flex-col">
          {order.history.map((entry, index) => (
            <li key={entry.id} className="relative flex gap-3 pb-4 last:pb-0">
              {index < order.history.length - 1 ? (
                <span
                  aria-hidden="true"
                  className="absolute inset-s-[3.5px] top-3.5 bottom-0 w-px bg-(--s-line)"
                />
              ) : null}
              <span
                aria-hidden="true"
                className={
                  index === order.history.length - 1
                    ? "mt-1.5 size-2 shrink-0 rounded-full bg-(--s-foreground)"
                    : "mt-1.5 size-2 shrink-0 rounded-full bg-(--s-control-line)"
                }
              />
              <div className="flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 text-sm/5">
                <span className="text-(--s-foreground)">
                  <EventLabel entry={entry} t={t} price={price} />
                </span>
                <time
                  dateTime={entry.time.toISOString()}
                  className="text-[13px]/5 text-(--s-soft) tabular-nums"
                >
                  {formatDate(entry.time, locale)}
                </time>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section
        aria-labelledby="order-summary"
        className={orderSummaryCardClassName}
      >
        <h2 id="order-summary" className="sr-only">
          {t("orderStatus.summary")}
        </h2>
        <ul className="flex flex-col divide-y divide-(--s-line)">
          {order.items.map((item) => (
            <li
              key={item.id}
              className="flex items-center justify-between gap-3 py-2.5 text-[13px]/5 lg:py-3 lg:text-sm/5"
            >
              <span className="flex min-w-0 items-center gap-3">
                {item.image ? (
                  <Image
                    src={item.image.url}
                    alt=""
                    width={40}
                    height={40}
                    sizes="40px"
                    className="size-10 shrink-0 rounded-(--s-radius-badge) bg-(--s-tile) object-cover"
                  />
                ) : null}
                <span className="flex min-w-0 flex-col">
                  <bdi className="text-(--s-foreground)">
                    {item.productName}
                  </bdi>
                  <span className="text-(--s-soft)">
                    {item.variantName && item.variantName !== "Default" ? (
                      <>
                        <VariantName name={item.variantName} />
                        {" · "}
                      </>
                    ) : null}
                    {t("orderStatus.quantity", { count: item.quantity })}
                  </span>
                </span>
              </span>
              <span className="shrink-0 font-medium text-(--s-foreground) tabular-nums lg:font-normal">
                <bdi dir="ltr">{price(item.unitPrice * item.quantity)}</bdi>
              </span>
            </li>
          ))}
        </ul>
        {order.discountTotal > 0 ||
        order.giftCardTotal > 0 ||
        order.shippingTotal > 0 ||
        order.taxTotal > 0 ? (
          <SummaryLine label={t("orderStatus.subtotal")}>
            {price(order.subtotal)}
          </SummaryLine>
        ) : null}
        {order.discountTotal > 0 ? (
          <SummaryLine
            label={
              <>
                {t("orderStatus.discount")}
                {order.discountCode ? (
                  <>
                    {" · "}
                    <bdi>{order.discountCode}</bdi>
                  </>
                ) : null}
              </>
            }
          >
            −{price(order.discountTotal)}
          </SummaryLine>
        ) : null}
        {order.giftCardTotal > 0 ? (
          <SummaryLine
            label={
              <>
                {t("orderStatus.giftCard")}
                {order.giftCardLast4 ? (
                  <>
                    {" · "}
                    <bdi dir="ltr">•••• {order.giftCardLast4}</bdi>
                  </>
                ) : null}
              </>
            }
          >
            −{price(order.giftCardTotal)}
          </SummaryLine>
        ) : null}
        {order.shippingTotal > 0 || order.shippingRateName ? (
          <SummaryLine
            label={
              <>
                {t("orderStatus.shipping")}
                {order.shippingRateName ? (
                  <>
                    {" · "}
                    <bdi>{order.shippingRateName}</bdi>
                  </>
                ) : null}
              </>
            }
          >
            {price(order.shippingTotal)}
          </SummaryLine>
        ) : null}
        {order.taxTotal > 0 ? (
          <SummaryLine
            label={
              getTaxBehavior(order.currency) === "inclusive"
                ? t("orderStatus.taxIncluded")
                : t("orderStatus.tax")
            }
          >
            {price(order.taxTotal)}
          </SummaryLine>
        ) : null}
        <div className="flex items-baseline justify-between gap-3 border-t border-(--s-line) py-3 text-sm/5 font-semibold text-(--s-foreground) lg:text-base/6">
          <span className="lg:font-medium">{t("orderStatus.total")}</span>
          <span className="text-[15px]/5 font-semibold tabular-nums lg:text-base/6">
            <bdi dir="ltr">{price(order.total)}</bdi>
          </span>
        </div>
        {order.refundedAmount > 0 ? (
          <SummaryLine label={t("orderStatus.refunded")}>
            −{price(order.refundedAmount)}
          </SummaryLine>
        ) : null}
      </section>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        {status === "pending" ? null : (
          <BuyAgainButton
            slug={storefront.store.slug}
            locale={localeSegment}
            statusToken={token}
            label={t("account.buyAgain")}
            pendingLabel={t("account.buyingAgain")}
            errors={{
              soldOut: t("account.buyAgainSoldOut"),
              full: t("cart.full"),
              unavailable: t("account.buyAgainUnavailable"),
            }}
          />
        )}
        <Link
          href={storefront.href()}
          className="text-sm/5 font-medium text-(--s-foreground) underline underline-offset-4 transition-colors hover:text-(--s-body) lg:font-normal"
        >
          {t("orderStatus.backToStore")}
        </Link>
      </div>
    </Main>
  );
}

function OrderReviews({
  order,
  token,
  storefront,
  t,
}: {
  order: BuyerOrder;
  token: string;
  storefront: Storefront;
  t: Translator;
}) {
  const products = new Map<string, BuyerOrder["items"][number]>();
  for (const item of order.items) {
    if (item.productId && !products.has(item.productId)) {
      products.set(item.productId, item);
    }
  }
  if (products.size === 0) return null;

  const labels = {
    rating: t("orderStatus.reviews.rating"),
    ratingOptions: [1, 2, 3, 4, 5].map((rating) =>
      t("orderStatus.reviews.ratingOption", { rating }),
    ),
    name: t("orderStatus.reviews.name"),
    body: t("orderStatus.reviews.body"),
    optional: t("orderStatus.reviews.optional"),
    submit: t("orderStatus.reviews.submit"),
    submitting: t("orderStatus.reviews.submitting"),
    posted: t("orderStatus.reviews.posted"),
  };
  const errors = {
    rating: t("orderStatus.reviews.errors.rating"),
    authorName: t("orderStatus.reviews.errors.authorName"),
    body: t("orderStatus.reviews.errors.body"),
    busy: t("orderStatus.reviews.errors.busy"),
    notFulfilled: t("orderStatus.reviews.errors.notFulfilled"),
    alreadyReviewed: t("orderStatus.reviews.errors.alreadyReviewed"),
    unavailable: t("orderStatus.reviews.errors.unavailable"),
    network: t("orderStatus.reviews.errors.network"),
  };

  return (
    <section
      id={orderReviewsAnchor}
      aria-labelledby="order-reviews"
      className="flex scroll-mt-24 flex-col gap-3"
    >
      <div className="flex flex-col gap-1">
        <h2
          id="order-reviews"
          className="text-sm/5 font-semibold text-(--s-foreground)"
        >
          {t("orderStatus.reviews.heading")}
        </h2>
        <p className="text-[13px]/5 text-pretty text-(--s-soft) lg:text-sm/5">
          {t("orderStatus.reviews.intro")}
        </p>
      </div>
      <ul className="flex flex-col gap-3">
        {[...products].map(([productId, item]) => {
          const review = order.reviews[productId];
          return (
            <li
              key={productId}
              className="flex flex-col gap-3.5 rounded-(--s-radius-tile) bg-(--s-subtle) px-3.5 py-3.5 shadow-(--s-panel-ring) lg:px-6 lg:py-5"
            >
              <div className="flex min-w-0 items-center gap-3">
                {item.image ? (
                  <Image
                    src={item.image.url}
                    alt=""
                    width={40}
                    height={40}
                    sizes="40px"
                    className="size-10 shrink-0 rounded-(--s-radius-badge) bg-(--s-tile) object-cover"
                  />
                ) : null}
                <bdi className="min-w-0 truncate text-sm/5 font-medium text-(--s-foreground)">
                  {item.productName}
                </bdi>
              </div>
              <div aria-live="polite">
                {review ? (
                  <div className="flex flex-col gap-1.5">
                    <span className="inline-flex items-center gap-2 text-[13px]/5 text-(--s-soft)">
                      <Stars rating={review.rating} />
                      <span className="sr-only">
                        {t("store.reviewRating", { rating: review.rating })}
                      </span>
                      {t("orderStatus.reviews.yourReview")}
                      {" · "}
                      <bdi>{review.authorName}</bdi>
                    </span>
                    {review.body ? (
                      <p className="text-sm/5.5 text-pretty wrap-anywhere whitespace-pre-line text-(--s-body)">
                        {review.body}
                      </p>
                    ) : null}
                  </div>
                ) : null}
              </div>
              {review ? null : (
                <ReviewForm
                  slug={storefront.store.slug}
                  locale={storefront.locale}
                  token={token}
                  productId={productId}
                  productName={item.productName}
                  defaultAuthorName={order.defaultReviewAuthorName}
                  labels={labels}
                  errors={errors}
                />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function formatDate(date: Date, locale: Locale) {
  return new Intl.DateTimeFormat(locale, {
    dateStyle: "medium",
    timeZone: "UTC",
  }).format(date);
}

function EventLabel({
  entry,
  t,
  price,
}: {
  entry: OrderStatusEntry;
  t: Translator;
  price: (amount: number) => string;
}) {
  if (entry.kind === "refunded") {
    return t("orderStatus.event.refunded", {
      amount: isolate(price(entry.amount)),
    });
  }
  if (
    (entry.kind === "shipped" || entry.kind === "tracking_updated") &&
    entry.trackingNumber
  ) {
    return (
      <>
        {t(`orderStatus.event.${entry.kind}`)}
        {" · "}
        <bdi dir="ltr" className="font-mono text-[13px] wrap-anywhere">
          {entry.trackingNumber}
        </bdi>
      </>
    );
  }
  return t(`orderStatus.event.${entry.kind}`);
}

function TrackingNumber({
  trackingNumber,
  storeCountry,
}: {
  trackingNumber: string;
  storeCountry: string;
}) {
  const link = getTrackingLink(trackingNumber, storeCountry);
  const numberClassName = "font-mono text-[15px]/6 font-medium wrap-anywhere";
  if (!link) {
    return (
      <bdi
        dir="ltr"
        className={`${numberClassName} self-start text-(--s-foreground) select-all`}
      >
        {trackingNumber}
      </bdi>
    );
  }
  return (
    <a
      href={link.href}
      target="_blank"
      rel="noreferrer"
      className="group/tracking inline-flex items-center gap-1.5 self-start text-(--s-foreground)"
    >
      <bdi
        dir="ltr"
        className={`${numberClassName} underline underline-offset-4 transition-colors group-hover/tracking:text-(--s-body)`}
      >
        {trackingNumber}
      </bdi>
      <span className="text-[13px]/5 text-(--s-soft)">{link.carrier}</span>
      <ArrowUpRightIcon
        aria-hidden="true"
        strokeWidth={1.5}
        className="size-4 shrink-0 text-(--s-soft) rtl:-scale-x-100"
      />
    </a>
  );
}

function SummaryLine({
  label,
  children,
}: {
  label: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-(--s-line) py-2.5 text-[13px]/5 lg:py-3 lg:text-sm/5">
      <span className="min-w-0 text-(--s-soft)">{label}</span>
      <span className="shrink-0 font-medium text-(--s-foreground) tabular-nums lg:font-normal">
        <bdi dir="ltr">{children}</bdi>
      </span>
    </div>
  );
}

function StatusIcon({ status }: { status: BuyerStatus }) {
  const className = "size-6 lg:size-8";
  if (status === "shipped") {
    return (
      <TruckIcon
        aria-hidden="true"
        strokeWidth={1.5}
        className={`${className} text-(--s-success)`}
      />
    );
  }
  if (status === "paid") {
    return (
      <CircleCheckIcon
        aria-hidden="true"
        strokeWidth={1.5}
        className={`${className} text-(--s-success)`}
      />
    );
  }
  if (status === "pending") {
    return (
      <ClockIcon
        aria-hidden="true"
        strokeWidth={1.5}
        className={`${className} text-(--s-warning)`}
      />
    );
  }
  if (status === "refunded" || status === "canceled") {
    return (
      <RotateCcwIcon
        aria-hidden="true"
        strokeWidth={1.5}
        className={`${className} text-(--s-soft)`}
      />
    );
  }
  return (
    <CircleXIcon
      aria-hidden="true"
      strokeWidth={1.5}
      className={`${className} text-(--s-soft)`}
    />
  );
}
