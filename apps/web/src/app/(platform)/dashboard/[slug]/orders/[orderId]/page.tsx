import type { Metadata } from "next";

import { getStoreOrder } from "@skateshop/db/orders";
import { listOrderRefunds } from "@skateshop/db/refunds";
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
import { isUnsentRefundExpired } from "@/lib/refunds";

import { Skeleton } from "../../skeleton";
import { OrderDate } from "../order-date";
import { OrderStatusPill } from "../order-status-pill";
import { OrderActions } from "./order-actions";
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

  const db = await getDb();
  const [order, refunds] = await Promise.all([
    getStoreOrder(db, store.id, orderId),
    listOrderRefunds(db, store.id, orderId),
  ]);
  if (!order) notFound();

  const now = new Date();
  const stripeUrl = getStripeOrderDashboardUrl(order);
  const boughtLanguage = languageNames.of(order.locale) ?? order.locale;
  const totalQuantity = order.items.reduce(
    (sum, item) => sum + item.quantity,
    0,
  );
  const isPaid = order.paidAt !== null;
  const canShip = order.status === "paid" || order.status === "fulfilled";
  const shownRefunds = refunds.filter(
    (refund) =>
      refund.status === "succeeded" || !isUnsentRefundExpired(refund, now),
  );
  const pendingRefunds = shownRefunds.filter(
    (refund) => refund.status === "pending",
  );
  const pendingQuantity = new Map<string, number>();
  for (const refund of pendingRefunds) {
    for (const item of refund.items) {
      pendingQuantity.set(
        item.orderItemId,
        (pendingQuantity.get(item.orderItemId) ?? 0) + item.quantity,
      );
    }
  }
  const refundableAmount = canShip
    ? Math.max(
        0,
        order.total -
          order.refundedAmount -
          pendingRefunds.reduce((sum, refund) => sum + refund.amount, 0),
      )
    : 0;
  const itemNames = new Map(
    order.items.map((item) => [
      item.id,
      item.variantName
        ? `${item.productName} · ${item.variantName}`
        : item.productName,
    ]),
  );

  const history: {
    id: string;
    label: string;
    note?: string | null;
    time: Date;
    tone: "success" | "muted" | "info";
  }[] = [];

  for (const refund of shownRefunds) {
    const count = refund.items.reduce((sum, item) => sum + item.quantity, 0);
    const amount = formatPrice(refund.amount, order.currency, "en");
    const details = [
      refund.status === "pending"
        ? `${amount} refund processing`
        : refund.cancel
          ? `Canceled · ${amount} refunded`
          : refund.source === "stripe"
            ? `${amount} refunded in Stripe`
            : `${amount} refunded`,
      count > 0 && !refund.cancel
        ? count === 1
          ? "1 item"
          : `${count} items`
        : null,
      refund.restock && count > 0 && refund.status === "succeeded"
        ? "stock returned"
        : null,
    ].filter(Boolean);
    history.push({
      id: `refund-${refund.id}`,
      label: details.join(" · "),
      note: refund.reason,
      time: refund.appliedAt ?? refund.createdAt,
      tone: "muted",
    });
  }
  if (
    !refunds.some((refund) => refund.status === "succeeded") &&
    order.refundedAmount > 0
  ) {
    history.push({
      id: "refunded",
      label: `${formatPrice(order.refundedAmount, order.currency, "en")} refunded in Stripe`,
      time: order.refundedAt ?? order.updatedAt,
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
  if (order.status === "canceled" && !isPaid) {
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

  history.sort((a, b) => b.time.getTime() - a.time.getTime());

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
        <div className="flex flex-wrap items-center gap-2">
          <OrderActions
            slug={store.slug}
            orderId={order.id}
            orderNumber={formatOrderNumber(order.id)}
            currency={order.currency}
            refundableAmount={refundableAmount}
            hasShipping={order.shippingTotal > 0}
            items={order.items.map((item) => ({
              id: item.id,
              name: itemNames.get(item.id) ?? item.productName,
              unitPrice: item.unitPrice,
              remaining: Math.max(
                0,
                item.quantity -
                  item.refundedQuantity -
                  (pendingQuantity.get(item.id) ?? 0),
              ),
            }))}
            isShipped={order.shippedAt !== null}
            canCancel={
              order.status === "paid" &&
              order.shippedAt === null &&
              refundableAmount > 0
            }
          />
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
                    {item.refundedQuantity > 0 ? (
                      <span className="text-xs leading-4 text-muted-foreground">
                        {item.refundedQuantity === item.quantity
                          ? "Refunded"
                          : `${item.refundedQuantity} of ${item.quantity} refunded`}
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
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span className="text-sm leading-4.5 wrap-anywhere text-foreground">
                      {event.label}
                    </span>
                    {event.note ? (
                      <span className="text-[0.8125rem] leading-4.5 wrap-anywhere whitespace-pre-line text-muted-foreground">
                        {event.note}
                      </span>
                    ) : null}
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
              {isPaid
                ? "Paid through Stripe Checkout. Refunds made here or in your Stripe Dashboard both show on this order."
                : order.status === "pending"
                  ? "Waiting for the buyer to pay in Stripe Checkout."
                  : "Not paid. The checkout expired."}
            </p>
          </section>
        </aside>
      </div>
    </main>
  );
}
