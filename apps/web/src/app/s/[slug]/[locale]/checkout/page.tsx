import type { Metadata } from "next";

import { getOrderBySession } from "@skateshop/db/checkout";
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
import { syncCheckoutSession } from "@/lib/checkout-sync";
import { getCurrentStorefront } from "@/lib/current-storefront";
import { getDb } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import { getTranslator } from "@/lib/i18n";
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

export default async function CheckoutPage({
  searchParams,
}: CheckoutPageProps) {
  const storefront = await getCurrentStorefront();
  if (!storefront) notFound();

  return (
    <>
      <StoreHeader storefront={storefront} alternates={{}} />
      <Suspense
        fallback={
          <main
            id={MAIN_CONTENT_ID}
            className="mx-auto min-h-96 max-w-2xl"
            aria-busy="true"
          />
        }
      >
        <CheckoutSummary storefront={storefront} searchParams={searchParams} />
      </Suspense>
    </>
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
    order.status === "pending" ||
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
      <main
        id={MAIN_CONTENT_ID}
        className="mx-auto flex max-w-2xl flex-col gap-10 px-4 py-12 sm:px-6 sm:py-16"
      >
        <div className="flex flex-col gap-4">
          <StatusIcon status={status} />
          <h1 className="text-3xl leading-tight font-extrabold tracking-[-0.02em] text-balance font-stretch-expanded sm:text-4xl">
            {t(`checkout.${status}.title`)}
          </h1>
          <p className="max-w-prose text-lg text-pretty text-muted-foreground">
            {status === "paid" && order.email
              ? t("checkout.paid.bodyWithEmail", {
                  email: `\u2068${order.email}\u2069`,
                })
              : status === "shipped" && order.trackingNumber
                ? t("checkout.shipped.bodyWithTracking", {
                    tracking: `\u2068${order.trackingNumber}\u2069`,
                  })
                : t(`checkout.${status}.body`)}
          </p>
        </div>
        {status === "canceled" ? null : (
          <section
            aria-labelledby="order-summary"
            className="flex flex-col gap-4 rounded-xl border bg-card p-5 sm:p-6"
          >
            <h2 id="order-summary" className="font-semibold">
              {t("checkout.summary")}
            </h2>
            <ul className="flex flex-col divide-y">
              {order.items.map((item) => (
                <li
                  key={`${item.productName}-${item.variantName}`}
                  className="flex items-baseline justify-between gap-4 py-3 first:pt-0"
                >
                  <span className="flex flex-col">
                    <bdi className="font-medium">{item.productName}</bdi>
                    <span className="text-sm text-muted-foreground">
                      <bdi>{item.variantName}</bdi>
                      {item.quantity > 1 ? ` × ${item.quantity}` : null}
                    </span>
                  </span>
                  <span className="tabular-nums">
                    {price(item.unitPrice * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>
            {order.discountTotal > 0 ? (
              <div className="flex items-baseline justify-between gap-4 border-t pt-4">
                <span className="flex flex-col">
                  <span className="font-medium">{t("checkout.discount")}</span>
                  {order.discountCode ? (
                    <bdi className="text-sm text-muted-foreground">
                      {order.discountCode}
                    </bdi>
                  ) : null}
                </span>
                <bdi dir="ltr" className="tabular-nums">
                  −{price(order.discountTotal)}
                </bdi>
              </div>
            ) : null}
            {order.shippingTotal > 0 || order.shippingRateName ? (
              <div className="flex items-baseline justify-between gap-4 border-t pt-4">
                <span className="flex flex-col">
                  <span className="font-medium">{t("checkout.shipping")}</span>
                  {order.shippingRateName ? (
                    <bdi className="text-sm text-muted-foreground">
                      {order.shippingRateName}
                    </bdi>
                  ) : null}
                </span>
                <span className="tabular-nums">
                  {price(order.shippingTotal)}
                </span>
              </div>
            ) : null}
            {order.taxTotal > 0 ? (
              <div className="flex items-baseline justify-between gap-4 border-t pt-4">
                <span className="font-medium">
                  {getTaxBehavior(order.currency) === "inclusive"
                    ? t("checkout.taxIncluded")
                    : t("checkout.tax")}
                </span>
                <span className="tabular-nums">{price(order.taxTotal)}</span>
              </div>
            ) : null}
            <div className="flex items-baseline justify-between gap-4 border-t-2 border-foreground pt-4 text-lg font-bold">
              <span>{t("checkout.total")}</span>
              <span className="tabular-nums">{price(order.total)}</span>
            </div>
          </section>
        )}
        <Link
          href={storefront.href()}
          className="self-start text-sm font-medium underline underline-offset-4"
        >
          {t("checkout.backToStore")}
        </Link>
      </main>
    </>
  );
}

function StatusIcon({
  status,
}: {
  status: "paid" | "shipped" | "pending" | "canceled" | "refunded";
}) {
  if (status === "shipped") {
    return <TruckIcon aria-hidden="true" className="size-10 text-success" />;
  }
  if (status === "refunded") {
    return (
      <RotateCcwIcon
        aria-hidden="true"
        className="size-10 text-muted-foreground"
      />
    );
  }
  if (status === "paid") {
    return (
      <CircleCheckIcon aria-hidden="true" className="size-10 text-success" />
    );
  }
  if (status === "pending") {
    return <ClockIcon aria-hidden="true" className="size-10 text-warning" />;
  }
  return (
    <CircleXIcon aria-hidden="true" className="size-10 text-muted-foreground" />
  );
}
