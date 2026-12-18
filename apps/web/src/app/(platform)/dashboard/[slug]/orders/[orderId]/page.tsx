import type { Metadata } from "next";

import { getStoreCustomerId } from "@skateshop/db/customers";
import { listOrderGiftCards, maskGiftCardCode } from "@skateshop/db/gift-cards";
import { ownerEmailKinds } from "@skateshop/db/order-emails";
import {
  listOrderTimeline,
  maxOrderNoteLength,
} from "@skateshop/db/order-events";
import { getStoreOrder } from "@skateshop/db/orders";
import { listOrderRefunds } from "@skateshop/db/refunds";
import { canStoreRole } from "@skateshop/db/store-roles";
import { Button } from "@skateshop/ui/components/button";
import { Main } from "@skateshop/ui/components/main";
import { ArrowUpRightIcon, PackageIcon, PrinterIcon } from "lucide-react";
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
import { isUnsentRefundExpired } from "@/lib/refunds";
import { requireStoreAccess } from "@/lib/store-access";
import { getTaxBehavior } from "@/lib/tax";

import { Skeleton } from "../../skeleton";
import { OrderDate } from "../order-date";
import { OrderStatusPill } from "../order-status-pill";
import { markOrderShippedAction } from "../shipping-actions";
import { OrderActions } from "./order-actions";
import { OrderNoteForm } from "./order-note-form";
import { OrderTimeline, type OrderTimelineItem } from "./order-timeline";
import { ShipOrderForm } from "./ship-order-form";

const languageNames = new Intl.DisplayNames(["en"], { type: "language" });
const countryNames = new Intl.DisplayNames(["en"], { type: "region" });
const orderEmailSubjects = {
  new_order: "New order",
  order_confirmation: "Order confirmation",
  order_shipped: "Shipping",
  order_refunded: "Refund",
  abandoned_cart: "Cart reminder",
  low_stock: "Low stock",
  gift_card: "Gift card",
} as const;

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
        <Main
          aria-busy="true"
          className="mx-auto flex w-full max-w-5xl flex-col gap-6 md:gap-8"
        >
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between gap-4">
              <nav
                aria-label="Breadcrumb"
                className="flex min-w-0 items-center gap-1.5 text-[0.8125rem] leading-4 text-muted-foreground"
              >
                <Link
                  href="../orders"
                  className="rounded-sm transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                >
                  Orders
                </Link>
                <span aria-hidden="true">/</span>
              </nav>
              <div className="flex flex-wrap items-center justify-end gap-2">
                <Skeleton className="h-8 w-8 rounded-md sm:w-28" />
                <Skeleton className="h-8 w-32 rounded-md" />
              </div>
            </div>
            <div className="flex flex-col items-start gap-1">
              <Skeleton className="mb-1 h-5.5 w-16 rounded-full lg:hidden" />
              <Skeleton className="h-7 w-36" />
              <Skeleton className="h-4.5 w-56" />
            </div>
          </div>
          <div
            aria-hidden="true"
            className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_16rem] lg:gap-0"
          >
            <div className="flex min-w-0 flex-col gap-8 lg:pe-10">
              <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-5">
                <div className="flex items-center justify-between gap-2">
                  <Skeleton className="h-5 w-24" />
                  <Skeleton className="h-8 w-20 rounded-md" />
                </div>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Skeleton className="h-9 flex-1 rounded-lg" />
                  <Skeleton className="h-9 w-full rounded-lg sm:w-32" />
                </div>
              </div>
              <div className="flex flex-col">
                <div className="flex h-7.5 items-center">
                  <Skeleton className="h-3.5 w-14" />
                </div>
                {Array.from({ length: 2 }).map((_, index) => (
                  <div
                    key={index}
                    className="flex items-center gap-3 border-t border-border py-2"
                  >
                    <Skeleton className="size-9 shrink-0 rounded-md" />
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <Skeleton className="h-4 w-44" />
                      <Skeleton className="h-3.5 w-24" />
                    </div>
                    <Skeleton className="h-4 w-16 shrink-0" />
                  </div>
                ))}
                <div className="flex flex-col gap-2 border-t border-border py-3">
                  <div className="flex justify-between">
                    <Skeleton className="h-4 w-20" />
                    <Skeleton className="h-4 w-16" />
                  </div>
                  <div className="flex justify-between">
                    <Skeleton className="h-4 w-18" />
                    <Skeleton className="h-4 w-14" />
                  </div>
                  <div className="flex justify-between border-t border-border pt-2">
                    <Skeleton className="h-4 w-14" />
                    <Skeleton className="h-4 w-20" />
                  </div>
                </div>
              </div>
              <div className="flex flex-col">
                <div className="flex h-7.5 items-center">
                  <Skeleton className="h-3.5 w-18" />
                </div>
                <div className="flex flex-col gap-3 border-t border-border py-3">
                  <Skeleton className="h-4 w-64" />
                  <Skeleton className="h-4 w-52" />
                  <Skeleton className="h-4 w-56" />
                </div>
                <Skeleton className="h-10 w-full rounded-lg" />
              </div>
            </div>
            <aside className="border-t border-border pt-6 lg:border-s lg:border-t-0 lg:ps-6 lg:pt-0">
              <dl className="flex flex-col gap-5">
                {Array.from({ length: 6 }).map((_, index) => (
                  <div key={index} className="flex flex-col gap-1.5">
                    <dt className="flex h-4 items-center">
                      <Skeleton className="h-3 w-18" />
                    </dt>
                    <dd className="flex flex-col gap-1">
                      <Skeleton className="h-4.5 w-36" />
                      {index < 4 ? <Skeleton className="h-4 w-28" /> : null}
                      {index === 2 ? <Skeleton className="h-4 w-32" /> : null}
                    </dd>
                  </div>
                ))}
              </dl>
            </aside>
          </div>
        </Main>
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
  const store = await requireStoreAccess(slug, "orders");
  if (!isOrderId(orderId)) notFound();

  const db = await getDb();
  const [order, refunds, timeline, customerId, boughtGiftCards] =
    await Promise.all([
      getStoreOrder(db, store.id, orderId),
      listOrderRefunds(db, store.id, orderId),
      listOrderTimeline(db, store.id, orderId),
      getStoreCustomerId(db, store.id, orderId),
      listOrderGiftCards(db, store.id, orderId),
    ]);
  if (!order) notFound();
  const hasShippableItems = boughtGiftCards.length === 0;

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
      item.storeVariantName
        ? `${item.storeProductName} · ${item.storeVariantName}`
        : item.storeProductName,
    ]),
  );
  const orderedNames = new Map(
    order.items.map((item) => [
      item.id,
      item.variantName
        ? `${item.productName} · ${item.variantName}`
        : item.productName,
    ]),
  );

  const itemCount = totalQuantity === 1 ? "1 item" : `${totalQuantity} items`;
  const history: OrderTimelineItem[] = timeline.map((entry) => {
    if (entry.type === "email") {
      const recipient = ownerEmailKinds.has(entry.kind)
        ? "the store owner"
        : (order.email ?? "the buyer");
      const subject = orderEmailSubjects[entry.kind];
      return {
        id: entry.id,
        time: entry.time,
        actor: null,
        action: entry.isSent
          ? `${subject} email sent to ${recipient}`
          : `${subject} email to ${recipient} couldn't be sent`,
        tone: "muted",
      };
    }
    const actor =
      entry.actor === "stripe"
        ? "Stripe"
        : entry.actor === "buyer"
          ? (order.shippingAddress?.name ?? "The buyer")
          : (entry.userName ?? "A team member");
    switch (entry.kind) {
      case "placed":
        return {
          id: entry.id,
          time: entry.time,
          actor,
          action: `started checkout · ${itemCount} held`,
          tone: "info",
        };
      case "paid":
        return {
          id: entry.id,
          time: entry.time,
          actor,
          action: "confirmed the payment",
          tone: "success",
        };
      case "expired":
        return {
          id: entry.id,
          time: entry.time,
          actor,
          action: "closed the checkout without payment · stock returned",
          tone: "muted",
        };
      case "shipped":
        return {
          id: entry.id,
          time: entry.time,
          actor,
          action: entry.body
            ? `marked it shipped · tracking ${entry.body}`
            : "marked it shipped",
          tone: "done",
        };
      case "tracking_updated":
        return {
          id: entry.id,
          time: entry.time,
          actor,
          action: entry.body
            ? `changed the tracking number to ${entry.body}`
            : "removed the tracking number",
          tone: "muted",
        };
      case "note":
        return {
          id: entry.id,
          time: entry.time,
          actor,
          action: "added a private note",
          note: entry.body ?? "",
          tone: "muted",
        };
    }
  });

  for (const refund of shownRefunds) {
    const count = refund.items.reduce((sum, item) => sum + item.quantity, 0);
    const amount = formatPrice(refund.amount, order.currency, "en");
    const details = [
      refund.status === "pending"
        ? `started a ${amount} refund`
        : refund.cancel
          ? refund.amount > 0
            ? `canceled the order · ${amount} refunded`
            : "canceled the order"
          : `refunded ${amount}`,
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
      actor:
        refund.source === "stripe"
          ? "Stripe Dashboard"
          : (refund.createdByName ?? "A team member"),
      action: details.join(" · "),
      detail: refund.reason,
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
      actor: "Stripe Dashboard",
      action: `refunded ${formatPrice(order.refundedAmount, order.currency, "en")}`,
      time: order.refundedAt ?? order.updatedAt,
      tone: "muted",
    });
  }
  if (order.status === "fulfilled" && !order.shippedAt) {
    history.push({
      id: "fulfilled",
      actor: null,
      action: "Order fulfilled",
      time: order.updatedAt,
      tone: "done",
    });
  }

  history.sort((a, b) => a.time.getTime() - b.time.getTime());

  const shippingCountry = order.shippingAddress?.country
    ? (countryNames.of(order.shippingAddress.country.toUpperCase()) ??
      order.shippingAddress.country)
    : null;

  const sectionHeading =
    "flex h-7.5 items-center text-[0.8125rem] font-medium text-foreground";
  const money = (amount: number) => formatPrice(amount, order.currency, "en");

  return (
    <Main className="mx-auto flex w-full max-w-5xl flex-col gap-6 md:gap-8">
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4">
          <nav
            aria-label="Breadcrumb"
            className="flex min-w-0 items-center gap-1.5 text-[0.8125rem] leading-4 text-muted-foreground"
          >
            <Link
              href={`/dashboard/${store.slug}/orders`}
              className="rounded-sm transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              Orders
            </Link>
            <span aria-hidden="true">/</span>
          </nav>
          <div className="flex flex-wrap items-center justify-end gap-2">
            {canStoreRole(store.role, "refunds") ? (
              <OrderActions
                slug={store.slug}
                orderId={order.id}
                orderNumber={formatOrderNumber(order.id)}
                currency={order.currency}
                refundableAmount={refundableAmount}
                totals={{
                  subtotal: order.subtotal,
                  discountTotal: order.discountTotal,
                  giftCardTotal: order.giftCardTotal,
                  isTaxedBeforeGiftCard: order.isTaxedBeforeGiftCard,
                  shippingTotal: order.shippingTotal,
                  taxTotal: order.taxTotal,
                  total: order.total,
                }}
                hasShipping={order.shippingTotal > 0}
                items={order.items.map((item) => ({
                  id: item.id,
                  name: itemNames.get(item.id) ?? item.storeProductName,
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
                  (refundableAmount > 0 ||
                    (order.total === 0 && !order.stripePaymentIntentId))
                }
              />
            ) : null}
            {canShip && hasShippableItems ? (
              <Button
                size="sm"
                variant="outline"
                render={
                  <Link
                    href={`/packing-slips/${store.slug}?orders=${order.id}`}
                  />
                }
              >
                <PrinterIcon aria-hidden="true" className="size-3.5" />
                <span className="max-sm:sr-only">Packing slip</span>
              </Button>
            ) : null}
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
        <div className="flex flex-col items-start gap-1">
          <h1 className="font-mono text-xl leading-7 font-medium tracking-[-0.02em] text-foreground">
            {formatOrderNumber(order.id)}
          </h1>
          <OrderStatusPill
            status={order.status}
            className="order-first mb-1 lg:hidden"
          />
          <p className="text-[0.8125rem] leading-4.5 text-muted-foreground">
            {totalQuantity === 1 ? "1 item" : `${totalQuantity} items`} ·{" "}
            {money(order.total)}
            {order.shippingAddress?.name ? (
              <>
                {" "}
                · <bdi>{order.shippingAddress.name}</bdi>
              </>
            ) : null}
          </p>
        </div>
      </div>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_16rem] lg:gap-0">
        <div className="flex min-w-0 flex-col gap-8 lg:pe-10">
          {canShip && hasShippableItems ? (
            <ShipOrderForm
              action={markOrderShippedAction.bind(null, store.slug, order.id)}
              isShipped={order.status === "fulfilled"}
              trackingNumber={order.trackingNumber}
            />
          ) : null}

          <section aria-labelledby="order-items-heading">
            <h2 id="order-items-heading" className={sectionHeading}>
              Items
            </h2>
            <ul className="flex flex-col">
              {order.items.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center gap-3 border-t border-border py-2"
                >
                  <div className="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-md bg-muted text-muted-foreground">
                    {item.image ? (
                      <Image
                        src={item.image.url}
                        alt={item.image.alt ?? item.storeProductName}
                        width={36}
                        height={36}
                        className="size-full object-cover"
                      />
                    ) : (
                      <PackageIcon aria-hidden="true" className="size-4" />
                    )}
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[0.8125rem] leading-4.5 font-medium text-foreground">
                      {item.storeProductName}
                      {item.storeVariantName ? (
                        <span className="font-normal text-muted-foreground">
                          {" "}
                          · {item.storeVariantName}
                        </span>
                      ) : null}
                    </span>
                    {orderedNames.get(item.id) !== itemNames.get(item.id) ? (
                      <span className="truncate text-xs leading-4 text-muted-foreground">
                        Ordered as <bdi>{orderedNames.get(item.id)}</bdi>
                      </span>
                    ) : null}
                    {item.refundedQuantity > 0 ? (
                      <span className="text-xs leading-4 text-muted-foreground">
                        {item.refundedQuantity === item.quantity
                          ? "Refunded"
                          : `${item.refundedQuantity} of ${item.quantity} refunded`}
                      </span>
                    ) : null}
                    <span className="flex min-w-0 gap-1.5 font-mono text-xs leading-4 text-muted-foreground">
                      {item.sku ? (
                        <span className="min-w-0 truncate">{item.sku} ·</span>
                      ) : null}
                      <span className="shrink-0 tabular-nums">
                        {item.quantity} × {money(item.unitPrice)}
                      </span>
                    </span>
                  </div>
                  <span className="text-end font-mono text-[0.8125rem] leading-4 whitespace-nowrap text-foreground tabular-nums">
                    {money(item.unitPrice * item.quantity)}
                  </span>
                </li>
              ))}
            </ul>
            <dl className="flex flex-col border-t border-border pt-1.5 text-[0.8125rem]">
              {order.subtotal !== order.total ? (
                <div className="flex h-7.5 items-center justify-between gap-4">
                  <dt className="text-muted-foreground">Subtotal</dt>
                  <dd className="font-mono text-foreground tabular-nums">
                    {money(order.subtotal)}
                  </dd>
                </div>
              ) : null}
              {order.discountTotal > 0 ? (
                <div className="flex h-7.5 items-center justify-between gap-4">
                  <dt className="min-w-0 truncate text-muted-foreground">
                    {order.discountCode ? (
                      <>
                        Discount ·{" "}
                        <span className="font-mono">{order.discountCode}</span>
                      </>
                    ) : (
                      "Discount"
                    )}
                  </dt>
                  <dd className="font-mono text-foreground tabular-nums">
                    −{money(order.discountTotal)}
                  </dd>
                </div>
              ) : null}
              {order.giftCardTotal > 0 ? (
                <div className="flex h-7.5 items-center justify-between gap-4">
                  <dt className="min-w-0 truncate text-muted-foreground">
                    Gift card
                    {order.giftCardLast4 ? (
                      <>
                        {" "}
                        ·{" "}
                        <span className="font-mono">
                          •••• {order.giftCardLast4}
                        </span>
                      </>
                    ) : null}
                  </dt>
                  <dd className="font-mono text-foreground tabular-nums">
                    −{money(order.giftCardTotal)}
                  </dd>
                </div>
              ) : null}
              {order.shippingTotal > 0 ? (
                <div className="flex h-7.5 items-center justify-between gap-4">
                  <dt className="min-w-0 truncate text-muted-foreground">
                    {order.shippingRateName ? (
                      <>
                        Shipping · <bdi>{order.shippingRateName}</bdi>
                      </>
                    ) : (
                      "Shipping"
                    )}
                  </dt>
                  <dd className="font-mono text-foreground tabular-nums">
                    {money(order.shippingTotal)}
                  </dd>
                </div>
              ) : null}
              {order.taxTotal > 0 ? (
                <div className="flex h-7.5 items-center justify-between gap-4">
                  <dt className="text-muted-foreground">
                    {getTaxBehavior(order.currency) === "inclusive"
                      ? "Tax included"
                      : "Tax"}
                  </dt>
                  <dd className="font-mono text-foreground tabular-nums">
                    {money(order.taxTotal)}
                  </dd>
                </div>
              ) : null}
              <div className="flex h-7.5 items-center justify-between gap-4">
                <dt className="font-medium text-foreground">
                  {isPaid ? "Paid by the customer" : "Order total"}
                </dt>
                <dd className="font-mono font-medium text-foreground tabular-nums">
                  {money(order.total)}
                </dd>
              </div>
              {order.refundedAmount > 0 ? (
                <div className="flex h-7.5 items-center justify-between gap-4">
                  <dt className="text-muted-foreground">Refunded</dt>
                  <dd className="font-mono text-muted-foreground tabular-nums">
                    −{money(order.refundedAmount)}
                  </dd>
                </div>
              ) : null}
              {order.applicationFee > 0 ? (
                <>
                  <div className="flex h-7.5 items-center justify-between gap-4">
                    <dt className="text-muted-foreground">Platform fee</dt>
                    <dd className="font-mono text-muted-foreground tabular-nums">
                      −{money(order.applicationFee)}
                    </dd>
                  </div>
                  <div className="flex h-7.5 items-center justify-between gap-4">
                    <dt className="text-muted-foreground">
                      After platform fee
                    </dt>
                    <dd className="font-mono text-foreground tabular-nums">
                      {money(Math.max(0, order.total - order.applicationFee))}
                    </dd>
                  </div>
                </>
              ) : null}
            </dl>
          </section>

          <section
            aria-labelledby="order-history-heading"
            className="flex flex-col gap-2"
          >
            <h2 id="order-history-heading" className={sectionHeading}>
              Activity
            </h2>
            <OrderTimeline items={history} now={now} />
            <OrderNoteForm
              slug={store.slug}
              orderId={order.id}
              maxLength={maxOrderNoteLength}
            />
          </section>
        </div>

        <aside
          aria-label="Order details"
          className="border-t border-border pt-6 lg:sticky lg:top-7 lg:-me-1 lg:max-h-[calc(100svh-3.5rem)] lg:self-start lg:overflow-y-auto lg:border-s lg:border-t-0 lg:ps-6 lg:pe-1 lg:pt-0"
        >
          <dl className="flex flex-col gap-5 text-[0.8125rem] leading-4.5">
            <div className="flex flex-col gap-1.5 max-lg:hidden">
              <dt className="text-xs leading-4 text-muted-foreground">
                Status
              </dt>
              <dd>
                <OrderStatusPill status={order.status} />
              </dd>
            </div>
            <div className="flex flex-col gap-1.5">
              <dt className="text-xs leading-4 text-muted-foreground">
                {isPaid ? "Paid" : "Started"}
              </dt>
              <dd className="font-medium text-foreground">
                <OrderDate
                  date={order.paidAt ?? order.createdAt}
                  now={now}
                  withTime
                />
              </dd>
            </div>
            <div className="flex flex-col gap-1.5">
              <dt className="text-xs leading-4 text-muted-foreground">
                Customer
              </dt>
              <dd className="flex flex-col gap-0.5">
                {order.shippingAddress?.name ? (
                  <bdi className="font-medium text-foreground">
                    {order.shippingAddress.name}
                  </bdi>
                ) : null}
                <span className="break-all text-muted-foreground">
                  {order.email ?? "No email recorded"}
                </span>
                <span className="text-muted-foreground">
                  Bought in {boughtLanguage}
                </span>
                {customerId ? (
                  <Link
                    href={`/dashboard/${store.slug}/customers/${customerId}`}
                    className="w-max rounded-sm pt-1 text-foreground underline underline-offset-2 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    View customer
                  </Link>
                ) : null}
              </dd>
            </div>
            {boughtGiftCards.map((card) => (
              <div key={card.id} className="flex flex-col gap-1.5">
                <dt className="text-xs leading-4 text-muted-foreground">
                  Gift card
                </dt>
                <dd className="flex flex-col gap-0.5">
                  <Link
                    href={`/dashboard/${store.slug}/gift-cards/${card.id}`}
                    className="w-max rounded-sm font-mono font-medium text-foreground underline underline-offset-2 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                  >
                    {maskGiftCardCode(card.code)}
                  </Link>
                  <span className="text-muted-foreground">
                    For{" "}
                    {card.recipientName ? (
                      <bdi>{card.recipientName}</bdi>
                    ) : null}
                    {card.recipientName && card.recipientEmail ? " · " : null}
                    <span className="break-all">{card.recipientEmail}</span>
                  </span>
                </dd>
              </div>
            ))}
            {hasShippableItems ? (
              <div className="flex flex-col gap-1.5">
                <dt className="text-xs leading-4 text-muted-foreground">
                  Ship to
                </dt>
                <dd>
                  {order.shippingAddress ? (
                    <address className="text-foreground not-italic">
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
                  ) : null}
                  {order.shippingAddress ? (
                    <p className="pt-1 text-xs leading-4 text-muted-foreground">
                      Collected by Stripe Checkout
                    </p>
                  ) : (
                    <span className="text-muted-foreground">
                      No shipping address recorded.
                    </span>
                  )}
                </dd>
              </div>
            ) : null}
            {order.shippingRateName ? (
              <div className="flex flex-col gap-1.5">
                <dt className="text-xs leading-4 text-muted-foreground">
                  Shipping
                </dt>
                <dd className="flex flex-col gap-0.5">
                  <bdi className="font-medium text-foreground">
                    {order.shippingRateName}
                  </bdi>
                  {order.trackingNumber ? (
                    <span className="font-mono text-xs leading-4 break-all text-muted-foreground">
                      {order.trackingNumber}
                    </span>
                  ) : null}
                </dd>
              </div>
            ) : null}
            <div className="flex flex-col gap-1.5">
              <dt className="text-xs leading-4 text-muted-foreground">
                Payment
              </dt>
              <dd className="text-muted-foreground">
                {isPaid ? (
                  <>
                    Paid through Stripe Checkout. Refunds made here or in your{" "}
                    <a
                      href={stripeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-sm text-foreground underline underline-offset-2 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
                    >
                      Stripe Dashboard
                    </a>{" "}
                    both show on this order.
                  </>
                ) : order.status === "pending" ? (
                  "Waiting for the buyer to pay in Stripe Checkout."
                ) : (
                  "Not paid. The checkout expired."
                )}
              </dd>
            </div>
          </dl>
        </aside>
      </div>
    </Main>
  );
}
