import type { Metadata } from "next";
import type { ReactNode } from "react";

import { getOrderBySession } from "@skateshop/db/checkout";
import { Main } from "@skateshop/ui/components/main";
import { Skeleton } from "@skateshop/ui/components/skeleton";
import { MAIN_CONTENT_ID } from "@skateshop/ui/components/skip-nav";
import {
  CircleCheckIcon,
  CircleXIcon,
  ClockIcon,
  RotateCcwIcon,
  TruckIcon,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import type { Storefront } from "@/lib/storefront";

import { StoreHeader } from "@/components/store-header";
import { VariantName } from "@/components/variant-name";
import { syncCheckoutSession } from "@/lib/checkout-sync";
import { getCurrentStorefront } from "@/lib/current-storefront";
import { getDb } from "@/lib/db";
import { formatPrice, isolate } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";
import { formatOrderNumber } from "@/lib/orders";
import { getTaxBehavior } from "@/lib/tax";

import { ClearCart } from "./clear-cart";

type CheckoutPageProps = PageProps<"/s/[slug]/[locale]/checkout">;

export async function generateMetadata(): Promise<Metadata> {
  const storefront = await getCurrentStorefront();
  if (!storefront) return {};

  const t = getTranslator(storefront.locale);
  return { title: t("checkout.summary"), robots: { index: false } };
}

async function loadOrder(storeId: string, sessionId: string) {
  const db = await getDb();
  const order = await getOrderBySession(db, storeId, sessionId);
  if (order?.status !== "pending") return order;

  try {
    await syncCheckoutSession(order.stripeAccountId, sessionId);
  } catch (error) {
    console.error("Could not check the checkout session with Stripe", error);
    return order;
  }
  return getOrderBySession(db, storeId, sessionId);
}

const checkoutMainClassName =
  "mx-auto flex w-full max-w-140 flex-1 flex-col gap-3.5 bg-(--s-background) px-4 pt-10 pb-12 lg:max-w-164 lg:gap-6 lg:px-12 lg:pt-24 lg:pb-30";
const checkoutCardClassName =
  "flex flex-col rounded-(--s-radius-tile) bg-(--s-subtle) px-3.5 pt-1 pb-3 shadow-(--s-panel-ring) lg:px-6 lg:py-2";

export default async function CheckoutPage({
  searchParams,
}: CheckoutPageProps) {
  const storefront = await getCurrentStorefront();
  if (!storefront) notFound();

  return (
    <>
      <StoreHeader storefront={storefront} alternates={{}} />
      <Suspense fallback={<CheckoutSummarySkeleton />}>
        <CheckoutSummary storefront={storefront} searchParams={searchParams} />
      </Suspense>
    </>
  );
}

function CheckoutSummarySkeleton() {
  return (
    <Main
      id={MAIN_CONTENT_ID}
      aria-busy="true"
      className={checkoutMainClassName}
    >
      <Skeleton aria-hidden="true" className="size-6 rounded-full lg:size-8" />
      <div aria-hidden="true" className="flex flex-col gap-2">
        <Skeleton className="h-5 w-32 rounded-(--s-radius-badge)" />
        <Skeleton className="h-8.5 w-60 rounded-(--s-radius-badge) lg:h-10 lg:w-72" />
        <div className="flex flex-col gap-1 py-0.5 lg:py-0">
          <Skeleton className="h-4.5 w-full max-w-96 rounded-(--s-radius-badge) lg:h-6 rtl:lg:h-7" />
          <Skeleton className="h-4.5 w-3/5 rounded-(--s-radius-badge) lg:hidden" />
        </div>
      </div>
      <div aria-hidden="true" className={checkoutCardClassName}>
        <div className="flex items-baseline justify-between gap-3 py-2.5 lg:py-3">
          <Skeleton className="h-5 w-40 rounded-(--s-radius-badge)" />
          <Skeleton className="h-5 w-14 rounded-(--s-radius-badge)" />
        </div>
        <div className="flex items-baseline justify-between gap-3 border-t border-(--s-line) py-2.5 lg:py-3">
          <Skeleton className="h-5 w-36 rounded-(--s-radius-badge)" />
          <Skeleton className="h-5 w-12 rounded-(--s-radius-badge)" />
        </div>
        <div className="flex items-baseline justify-between gap-3 border-t border-(--s-line) pt-3 lg:py-3">
          <Skeleton className="h-5 w-14 rounded-(--s-radius-badge) lg:h-6" />
          <Skeleton className="h-5 w-16 rounded-(--s-radius-badge) lg:h-6" />
        </div>
      </div>
      <Skeleton
        aria-hidden="true"
        className="h-5 w-28 rounded-(--s-radius-badge)"
      />
    </Main>
  );
}

interface CheckoutSummaryProps extends Pick<CheckoutPageProps, "searchParams"> {
  storefront: Storefront;
}

async function CheckoutSummary({
  storefront,
  searchParams,
}: CheckoutSummaryProps) {
  const { session_id: sessionId } = await searchParams;
  if (typeof sessionId !== "string") notFound();

  const order = await loadOrder(storefront.store.id, sessionId);
  if (!order) notFound();

  const t = getTranslator(storefront.locale);
  const price = (amount: number) =>
    formatPrice(amount, order.currency, storefront.locale);
  const status =
    order.status === "canceled" && order.paidAt
      ? "storeCanceled"
      : order.status === "pending" ||
          order.status === "canceled" ||
          order.status === "refunded"
        ? order.status
        : order.status === "fulfilled"
          ? "shipped"
          : "paid";

  return (
    <>
      {status === "canceled" ? null : (
        <ClearCart
          slug={storefront.store.slug}
          locale={storefront.locale}
          sessionId={sessionId}
        />
      )}
      <Main id={MAIN_CONTENT_ID} className={checkoutMainClassName}>
        <StatusIcon status={status} />

        <div className="flex flex-col gap-2">
          {status === "canceled" ? null : (
            <p className="text-[13px]/5 text-(--s-soft)">
              {t("orderStatus.orderNumber", {
                number: isolate(formatOrderNumber(order.id)),
              })}
            </p>
          )}
          <h1 className="s-heading text-[28px]/8.5 text-balance text-(--s-foreground) lg:text-[32px]/10">
            {t(`checkout.${status}.title`)}
          </h1>
          <p className="text-[15px]/5.5 text-pretty text-(--s-body) lg:text-base/6 rtl:lg:leading-7">
            {status === "paid" && order.total === 0 && order.giftCardTotal > 0
              ? t("checkout.paid.bodyGiftCard")
              : status === "paid" && order.email
                ? t.rich("checkout.paid.bodyWithEmail", {
                    email: order.email,
                    ltr: renderLtrValue,
                  })
                : status === "shipped" && order.trackingNumber
                  ? t.rich("checkout.shipped.bodyWithTracking", {
                      tracking: order.trackingNumber,
                      ltr: renderLtrValue,
                    })
                  : status === "storeCanceled" &&
                      order.total === 0 &&
                      order.giftCardTotal > 0
                    ? t("checkout.storeCanceled.bodyGiftCard", {
                        amount: isolate(price(order.giftCardTotal)),
                      })
                    : t(`checkout.${status}.body`)}
          </p>
        </div>

        {status === "canceled" ? null : (
          <section
            aria-labelledby="order-summary"
            className={checkoutCardClassName}
          >
            <h2 id="order-summary" className="sr-only">
              {t("checkout.summary")}
            </h2>
            <ul className="flex flex-col divide-y divide-(--s-line)">
              {order.items.map((item) => (
                <li
                  key={`${item.productName}-${item.variantName}`}
                  className="flex items-baseline justify-between gap-3 py-2.5 text-[13px]/5 lg:py-3 lg:text-sm/5"
                >
                  <span className="min-w-0 text-(--s-body)">
                    <bdi>{item.productName}</bdi>
                    {" / "}
                    <VariantName name={item.variantName} />
                    {` × ${item.quantity}`}
                  </span>
                  <span className="shrink-0 font-medium text-(--s-foreground) tabular-nums lg:font-normal">
                    <bdi dir="ltr">{price(item.unitPrice * item.quantity)}</bdi>
                  </span>
                </li>
              ))}
            </ul>
            {order.discountTotal > 0 ? (
              <div className="flex items-baseline justify-between gap-3 border-t border-(--s-line) py-2.5 text-[13px]/5 lg:py-3 lg:text-sm/5">
                <span className="min-w-0 text-(--s-soft)">
                  {t("checkout.discount")}
                  {order.discountCode ? (
                    <>
                      {" · "}
                      <bdi>{order.discountCode}</bdi>
                    </>
                  ) : null}
                </span>
                <span className="shrink-0 font-medium text-(--s-foreground) tabular-nums lg:font-normal">
                  <bdi dir="ltr">−{price(order.discountTotal)}</bdi>
                </span>
              </div>
            ) : null}
            {order.giftCardTotal > 0 ? (
              <div className="flex items-baseline justify-between gap-3 border-t border-(--s-line) py-2.5 text-[13px]/5 lg:py-3 lg:text-sm/5">
                <span className="min-w-0 text-(--s-soft)">
                  {t("checkout.giftCard")}
                  {order.giftCardLast4 ? (
                    <>
                      {" · "}
                      <bdi dir="ltr">•••• {order.giftCardLast4}</bdi>
                    </>
                  ) : null}
                </span>
                <span className="shrink-0 font-medium text-(--s-foreground) tabular-nums lg:font-normal">
                  <bdi dir="ltr">−{price(order.giftCardTotal)}</bdi>
                </span>
              </div>
            ) : null}
            {order.shippingTotal > 0 || order.shippingRateName ? (
              <div className="flex items-baseline justify-between gap-3 border-t border-(--s-line) py-2.5 text-[13px]/5 lg:py-3 lg:text-sm/5">
                <span className="min-w-0 text-(--s-soft)">
                  {t("checkout.shipping")}
                  {order.shippingRateName ? (
                    <>
                      {" · "}
                      <bdi>{order.shippingRateName}</bdi>
                    </>
                  ) : null}
                </span>
                <span className="shrink-0 font-medium text-(--s-foreground) tabular-nums lg:font-normal">
                  <bdi dir="ltr">{price(order.shippingTotal)}</bdi>
                </span>
              </div>
            ) : null}
            {order.taxTotal > 0 ? (
              <div className="flex items-baseline justify-between gap-3 border-t border-(--s-line) py-2.5 text-[13px]/5 lg:py-3 lg:text-sm/5">
                <span className="min-w-0 text-(--s-soft)">
                  {getTaxBehavior(order.currency) === "inclusive"
                    ? t("checkout.taxIncluded")
                    : t("checkout.tax")}
                </span>
                <span className="shrink-0 font-medium text-(--s-foreground) tabular-nums lg:font-normal">
                  <bdi dir="ltr">{price(order.taxTotal)}</bdi>
                </span>
              </div>
            ) : null}
            <div className="flex items-baseline justify-between gap-3 border-t border-(--s-line) pt-3 text-sm/5 font-semibold text-(--s-foreground) lg:py-3 lg:text-base/6">
              <span className="lg:font-medium">{t("checkout.total")}</span>
              <span className="text-[15px]/5 font-semibold tabular-nums lg:text-base/6">
                <bdi dir="ltr">{price(order.total)}</bdi>
              </span>
            </div>
          </section>
        )}

        <Link
          href={storefront.href()}
          className="self-start text-sm/5 font-medium text-(--s-foreground) underline underline-offset-4 transition-colors hover:text-(--s-body) lg:font-normal"
        >
          {t("checkout.backToStore")}
        </Link>
      </Main>
    </>
  );
}

function renderLtrValue(chunks: ReactNode) {
  return (
    <bdi dir="ltr" className="inline-block max-w-full wrap-anywhere">
      {chunks}
    </bdi>
  );
}

function StatusIcon({
  status,
}: {
  status:
    | "paid"
    | "shipped"
    | "pending"
    | "canceled"
    | "storeCanceled"
    | "refunded";
}) {
  if (status === "shipped") {
    return (
      <TruckIcon
        aria-hidden="true"
        strokeWidth={1.5}
        className="size-6 text-(--s-success) lg:size-8"
      />
    );
  }
  if (status === "refunded" || status === "storeCanceled") {
    return (
      <RotateCcwIcon
        aria-hidden="true"
        strokeWidth={1.5}
        className="size-6 text-(--s-soft) lg:size-8"
      />
    );
  }
  if (status === "paid") {
    return (
      <CircleCheckIcon
        aria-hidden="true"
        strokeWidth={1.5}
        className="size-6 text-(--s-success) lg:size-8"
      />
    );
  }
  if (status === "pending") {
    return (
      <ClockIcon
        aria-hidden="true"
        strokeWidth={1.5}
        className="size-6 text-(--s-warning) lg:size-8"
      />
    );
  }
  return (
    <CircleXIcon
      aria-hidden="true"
      strokeWidth={1.5}
      className="size-6 text-(--s-soft) lg:size-8"
    />
  );
}
