import type { Metadata } from "next";

import { getStoreOrder } from "@skateshop/db/orders";
import { Button } from "@skateshop/ui/components/button";
import { cn } from "@skateshop/ui/lib/utils";
import { ArrowUpRightIcon, PackageIcon } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { getDb } from "@/lib/db";
import { formatPrice } from "@/lib/format";
import {
  formatCityLine,
  formatOrderNumber,
  getStripeOrderDashboardUrl,
  isOrderId,
} from "@/lib/orders";
import { requireOwnerStore } from "@/lib/owner-store";
import { getTaxBehavior } from "@/lib/tax";

import { Skeleton } from "../../skeleton";
import { OrderDate } from "../order-date";
import { OrderStatusPill } from "../order-status-pill";
import { ShipOrderForm } from "./ship-order-form";

const languageNames = new Intl.DisplayNames(["en"], { type: "language" });
const countryNames = new Intl.DisplayNames(["en"], { type: "region" });

export async function generateMetadata({
  params,
}: PageProps<"/dashboard/[slug]/orders/[orderId]">): Promise<Metadata> {
  const { orderId } = await params;
  return {
    title: isOrderId(orderId) ? `Order ${formatOrderNumber(orderId)}` : "Order",
  };
}

export default function OrderDetailPage({
  params,
}: PageProps<"/dashboard/[slug]/orders/[orderId]">) {
  return (
    <Suspense
      fallback={
        <main
          aria-busy="true"
          className="mx-auto flex w-full max-w-5xl flex-col gap-6 md:gap-8"
        >
          <div className="flex flex-col gap-1.5">
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-1.5 text-[0.8125rem] leading-4 text-muted-foreground"
            >
              <Link
                href="../orders"
                className="transition-colors hover:text-foreground"
              >
                Orders
              </Link>
              <span aria-hidden="true">/</span>
            </nav>
            <Skeleton className="h-7.5 w-40" />
            <Skeleton className="h-4.5 w-56" />
          </div>
          <Skeleton className="h-96 rounded-xl" />
        </main>
      }
    >
      <OrderDetail params={params} />
    </Suspense>
  );
}

async function OrderDetail({
  params,
}: Pick<PageProps<"/dashboard/[slug]/orders/[orderId]">, "params">) {
  const { slug, orderId } = await params;
  const store = await requireOwnerStore(slug);
  if (!isOrderId(orderId)) notFound();

  const order = await getStoreOrder(await getDb(), store.id, orderId);
  if (!order) notFound();

  const now = new Date();
  const stripeUrl = getStripeOrderDashboardUrl(order);
  const boughtLanguage = languageNames.of(order.locale) ?? order.locale;
  const totalQuantity = order.items.reduce(
    (sum, item) => sum + item.quantity,
    0,
  );
  const isPaid =
    order.status === "paid" ||
    order.status === "fulfilled" ||
    order.status === "refunded";
  const canShip = order.status === "paid" || order.status === "fulfilled";

  const history: {
    id: string;
    label: string;
    time: Date;
    tone: "success" | "muted" | "info";
  }[] = [];

  if (order.status === "refunded") {
    history.push({
      id: "refunded",
      label: "Order refunded in Stripe",
      time: order.refundedAt ?? order.updatedAt,
      tone: "muted",
    });
  } else if (order.refundedAmount > 0) {
    history.push({
      id: "partly-refunded",
      label: `${formatPrice(order.refundedAmount, order.currency, "en")} refunded in Stripe`,
      time: order.updatedAt,
      tone: "muted",
    });
  }
  if (order.shippedAt) {
    history.push({
      id: "shipped",
      label: order.trackingNumber
        ? `Shipped · tracking ${order.trackingNumber}`
        : "Shipped",
      time: order.shippedAt,
      tone: "success",
    });
  } else if (order.status === "fulfilled") {
    history.push({
      id: "fulfilled",
      label: "Order fulfilled",
      time: order.updatedAt,
      tone: "success",
    });
  }
  if (isPaid) {
    history.push({
      id: "paid",
      label: "Payment succeeded",
      time: order.paidAt ?? order.updatedAt,
      tone: "success",
    });
  }
  if (order.status === "canceled") {
    history.push({
      id: "canceled",
      label: "Canceled · stock returned",
      time: order.updatedAt,
      tone: "muted",
    });
  }
  history.push({
    id: "created",
    label: `Checkout started · ${totalQuantity === 1 ? "1 item" : `${totalQuantity} items`} held`,
    time: order.createdAt,
    tone: "info",
  });

  const shippingCountry = order.shippingAddress?.country
    ? (countryNames.of(order.shippingAddress.country.toUpperCase()) ??
      order.shippingAddress.country)
    : null;

  return (
    <main className="mx-auto flex w-full max-w-5xl flex-col gap-6 md:gap-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-[0.8125rem] leading-4 text-muted-foreground"
          >
            <Link
              href={`/dashboard/${store.slug}/orders`}
              className="transition-colors hover:text-foreground"
            >
              Orders
            </Link>
            <span aria-hidden="true">/</span>
          </nav>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-mono text-2xl leading-7.5 font-semibold tracking-[-0.03em] text-foreground">
              {formatOrderNumber(order.id)}
            </h1>
            <OrderStatusPill status={order.status} />
          </div>
          <p className="text-sm leading-4.5 text-muted-foreground">
            <OrderDate
              date={order.paidAt ?? order.createdAt}
              now={now}
              withTime
            />{" "}
            · bought in {boughtLanguage}
          </p>
        </div>
        <Button
          size="sm"
          variant="outline"
          render={
            <a href={stripeUrl} target="_blank" rel="noopener noreferrer" />
          }
        >
          View in Stripe
          <ArrowUpRightIcon aria-hidden="true" className="size-3.5" />
        </Button>
      </div>

      <div className="flex flex-col items-start gap-8 lg:flex-row lg:gap-10">
        <div className="flex w-full min-w-0 flex-1 flex-col gap-8">
          {canShip ? (
            <ShipOrderForm
              slug={store.slug}
              orderId={order.id}
              isShipped={order.status === "fulfilled"}
              trackingNumber={order.trackingNumber}
            />
          ) : null}
          <section aria-labelledby="order-items-heading">
            <h2
              id="order-items-heading"
              className="pb-3 text-base leading-5 font-medium text-foreground"
            >
              Items
            </h2>
            <ul className="flex flex-col">
              {order.items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center gap-3.5 border-t border-border py-3"
                >
                  <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-muted text-muted-foreground">
                    {item.image ? (
                      <Image
                        src={item.image.url}
                        alt={item.image.alt ?? item.productName}
                        width={48}
                        height={48}
                        className="size-full object-cover"
                      />
                    ) : (
                      <PackageIcon aria-hidden="true" className="size-5" />
                    )}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="truncate text-sm leading-4.5 text-foreground">
                      {item.productName}
                      {item.variantName ? ` · ${item.variantName}` : ""}
                    </span>
                    {item.sku ? (
                      <span className="font-mono text-xs leading-4 text-muted-foreground">
                        {item.sku}
                      </span>
                    ) : null}
                    <span className="font-mono text-xs leading-4 text-muted-foreground tabular-nums sm:hidden">
                      {item.quantity} ×{" "}
                      {formatPrice(item.unitPrice, order.currency, "en")}
                    </span>
                  </div>
                  <span className="hidden font-mono text-[0.8125rem] leading-4 whitespace-nowrap text-muted-foreground tabular-nums sm:inline">
                    {item.quantity} ×{" "}
                    {formatPrice(item.unitPrice, order.currency, "en")}
                  </span>
                  <span className="min-w-20 text-end font-mono text-[0.8125rem] leading-4 whitespace-nowrap text-foreground tabular-nums">
                    {formatPrice(
                      item.unitPrice * item.quantity,
                      order.currency,
                      "en",
                    )}
                  </span>
                </li>
              ))}
            </ul>
            <dl className="flex flex-col gap-2 border-t border-border pt-3.5 text-sm">
              {order.subtotal !== order.total ? (
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted-foreground">Subtotal</dt>
                  <dd className="font-mono text-[0.8125rem] text-foreground tabular-nums">
                    {formatPrice(order.subtotal, order.currency, "en")}
                  </dd>
                </div>
              ) : null}
              {order.discountTotal > 0 ? (
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted-foreground">
                    {order.discountCode ? (
                      <>
                        Discount ·{" "}
                        <span className="font-mono text-[0.8125rem]">
                          {order.discountCode}
                        </span>
                      </>
                    ) : (
                      "Discount"
                    )}
                  </dt>
                  <dd className="font-mono text-[0.8125rem] text-foreground tabular-nums">
                    −{formatPrice(order.discountTotal, order.currency, "en")}
                  </dd>
                </div>
              ) : null}
              {order.shippingTotal > 0 ? (
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted-foreground">
                    {order.shippingRateName ? (
                      <>
                        Shipping · <bdi>{order.shippingRateName}</bdi>
                      </>
                    ) : (
                      "Shipping"
                    )}
                  </dt>
                  <dd className="font-mono text-[0.8125rem] text-foreground tabular-nums">
                    {formatPrice(order.shippingTotal, order.currency, "en")}
                  </dd>
                </div>
              ) : null}
              {order.taxTotal > 0 ? (
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted-foreground">
                    {getTaxBehavior(order.currency) === "inclusive"
                      ? "Tax included"
                      : "Tax"}
                  </dt>
                  <dd className="font-mono text-[0.8125rem] text-foreground tabular-nums">
                    {formatPrice(order.taxTotal, order.currency, "en")}
                  </dd>
                </div>
              ) : null}
              <div className="flex items-baseline justify-between gap-4">
                <dt className="text-[0.9375rem] font-medium text-foreground">
                  {isPaid ? "Paid by the customer" : "Order total"}
                </dt>
                <dd className="font-mono text-sm font-medium text-foreground tabular-nums">
                  {formatPrice(order.total, order.currency, "en")}
                </dd>
              </div>
              {order.refundedAmount > 0 ? (
                <div className="flex items-baseline justify-between gap-4">
                  <dt className="text-muted-foreground">Refunded</dt>
                  <dd className="font-mono text-[0.8125rem] text-muted-foreground tabular-nums">
                    −{formatPrice(order.refundedAmount, order.currency, "en")}
                  </dd>
                </div>
              ) : null}
              {order.applicationFee > 0 ? (
                <>
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="text-muted-foreground">Platform fee</dt>
                    <dd className="font-mono text-[0.8125rem] text-muted-foreground tabular-nums">
                      −{formatPrice(order.applicationFee, order.currency, "en")}
                    </dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-4">
                    <dt className="text-muted-foreground">
                      After platform fee
                    </dt>
                    <dd className="font-mono text-[0.8125rem] text-foreground tabular-nums">
                      {formatPrice(
                        Math.max(0, order.total - order.applicationFee),
                        order.currency,
                        "en",
                      )}
                    </dd>
                  </div>
                </>
              ) : null}
            </dl>
          </section>

          <section aria-labelledby="order-history-heading">
            <h2
              id="order-history-heading"
              className="pb-3.5 text-base leading-5 font-medium text-foreground"
            >
              History
            </h2>
            <ol className="flex flex-col gap-3">
              {history.map((event) => (
                <li key={event.id} className="flex items-baseline gap-3">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "size-2 shrink-0 -translate-y-px rounded-full",
                      event.tone === "success"
                        ? "bg-success"
                        : event.tone === "info"
                          ? "bg-ring"
                          : "bg-muted-foreground",
                    )}
                  />
                  <span className="min-w-0 flex-1 text-sm leading-4.5 wrap-anywhere text-foreground">
                    {event.label}
                  </span>
                  <span className="shrink-0 font-mono text-xs leading-4 text-muted-foreground tabular-nums">
                    <OrderDate date={event.time} now={now} withTime />
                  </span>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="flex w-full flex-col gap-5 lg:w-65 lg:shrink-0">
          <section className="flex flex-col gap-1.5">
            <h2 className="text-sm leading-4.5 font-medium text-foreground">
              Customer
            </h2>
            {order.shippingAddress?.name ? (
              <p className="text-sm leading-4.5 text-foreground">
                {order.shippingAddress.name}
              </p>
            ) : null}
            <p className="text-sm leading-4.5 break-all text-muted-foreground">
              {order.email ?? "No email recorded"}
            </p>
          </section>

          <section className="flex flex-col gap-1.5 border-t border-border pt-5">
            <h2 className="text-sm leading-4.5 font-medium text-foreground">
              Ship to
            </h2>
            {order.shippingAddress ? (
              <>
                <address className="text-sm leading-5 text-muted-foreground not-italic">
                  {order.shippingAddress.line1}
                  {order.shippingAddress.line2 ? (
                    <>
                      <br />
                      {order.shippingAddress.line2}
                    </>
                  ) : null}
                  <br />
                  {formatCityLine(order.shippingAddress)}
                  {shippingCountry ? (
                    <>
                      <br />
                      {shippingCountry}
                    </>
                  ) : null}
                </address>
                <p className="pt-1 text-xs leading-4 text-muted-foreground">
                  Collected by Stripe Checkout
                </p>
              </>
            ) : (
              <p className="text-sm leading-4.5 text-muted-foreground">
                No shipping address recorded.
              </p>
            )}
          </section>

          <section className="flex flex-col gap-1.5 border-t border-border pt-5">
            <h2 className="text-sm leading-4.5 font-medium text-foreground">
              Payment
            </h2>
            <p className="text-[0.8125rem] leading-4.5 text-muted-foreground">
              {isPaid ? (
                <>
                  Paid through Stripe Checkout. Refunds happen in your{" "}
                  <a
                    href={stripeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-foreground underline underline-offset-2"
                  >
                    Stripe Dashboard
                  </a>
                  .
                </>
              ) : order.status === "pending" ? (
                "Waiting for the buyer to pay in Stripe Checkout."
              ) : (
                "Not paid. The checkout expired."
              )}
            </p>
          </section>
        </aside>
      </div>
    </main>
  );
}
