"use client";

import { Button } from "@skateshop/ui/components/button";
import Image from "next/image";
import * as React from "react";

import {
  OrderTimeline,
  type OrderTimelineItem,
} from "@/app/(platform)/dashboard/[slug]/orders/[orderId]/order-timeline";
import { ShipOrderForm } from "@/app/(platform)/dashboard/[slug]/orders/[orderId]/ship-order-form";
import { OrderDate } from "@/app/(platform)/dashboard/[slug]/orders/order-date";
import { OrderStatusPill } from "@/app/(platform)/dashboard/[slug]/orders/order-status-pill";

import {
  formatLandingPrice,
  type Sale,
  useLandingStore,
} from "./landing-store";

const exampleTime = new Date("2026-12-22T10:02:00Z");
const exampleNumber = "#4F2A91C0";
const shipDelayMs = 400;

export function OrderDesk() {
  const { goods, lastSale, own, storeName } = useLandingStore();
  const sale = lastSale ?? {
    number: exampleNumber,
    product: goods.products[own ? 0 : 2],
    time: exampleTime,
  };

  return (
    <div className="landing-desk overflow-hidden rounded-xl bg-card text-card-foreground shadow-edge">
      <p className="flex h-14 items-center gap-2 border-b px-4 text-sm sm:px-6">
        <bdi className="min-w-0 truncate font-medium">{storeName}</bdi>
        <span className="shrink-0 text-muted-foreground">/ Orders</span>
      </p>
      <Order key={sale.number + sale.time.getTime()} sale={sale} />
    </div>
  );
}

function Order({ sale }: { sale: Sale }) {
  const { lastSale } = useLandingStore();
  const [attempt, setAttempt] = React.useState(0);
  const orderRef = React.useRef<HTMLDivElement>(null);
  const [shipment, setShipment] = React.useState<{
    trackingNumber: string;
    time: Date;
  } | null>(null);
  const { product, time } = sale;
  const now = shipment?.time ?? time;

  async function markShipped(_state: unknown, formData: FormData) {
    await new Promise((resolve) => setTimeout(resolve, shipDelayMs));
    const value = formData.get("trackingNumber");
    setShipment({
      trackingNumber: typeof value === "string" ? value.trim() : "",
      time: lastSale ? new Date() : exampleTime,
    });
    return { shippedAt: Date.now() };
  }

  function startOver() {
    setShipment(null);
    setAttempt((current) => current + 1);
    orderRef.current?.focus({ preventScroll: true });
  }

  const history: OrderTimelineItem[] = [
    {
      id: "placed",
      time,
      actor: "The buyer",
      action: "started checkout · 1 item held",
      tone: "info",
    },
    {
      id: "paid",
      time,
      actor: "Stripe",
      action: "confirmed the payment",
      tone: "success",
    },
    {
      id: "confirmation",
      time,
      actor: null,
      action: "Order confirmation email sent to the buyer",
      tone: "muted",
    },
  ];
  if (shipment) {
    history.push(
      {
        id: "shipped",
        time: shipment.time,
        actor: "You",
        action: shipment.trackingNumber
          ? `marked it shipped · tracking ${shipment.trackingNumber}`
          : "marked it shipped",
        tone: "done",
      },
      {
        id: "shipping-email",
        time: shipment.time,
        actor: null,
        action: "Shipping email sent to the buyer",
        tone: "muted",
      },
    );
  }

  return (
    <div
      ref={orderRef}
      tabIndex={-1}
      className="grid outline-none lg:grid-cols-2"
    >
      <div className="flex min-w-0 flex-col gap-6 p-4 sm:p-6">
        <div className="flex items-center gap-3 sm:gap-4">
          <span className="relative size-16 shrink-0 overflow-hidden rounded-lg bg-muted max-[21rem]:size-12">
            {product.image ? (
              <Image
                src={product.image}
                alt=""
                fill
                sizes="64px"
                className="object-cover"
              />
            ) : null}
          </span>
          <div className="@container min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <p className="truncate text-base/6 font-medium">
                {product.name.en}
              </p>
              <p className="font-mono text-base/6 font-medium tabular-nums">
                {formatLandingPrice(product.price)}
              </p>
            </div>
            <div className="mt-1 grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-1.5 gap-y-1 @sm:grid-cols-[auto_minmax(0,1fr)_auto] @sm:gap-x-2">
              <p className="truncate font-mono text-sm/5 text-muted-foreground">
                {sale.number}
              </p>
              <p className="order-last col-span-2 text-sm/5 text-muted-foreground @sm:order-0 @sm:col-span-1">
                <OrderDate date={time} now={now} withTime />
              </p>
              <OrderStatusPill status={shipment ? "fulfilled" : "paid"} />
            </div>
          </div>
        </div>
        <ShipOrderForm
          key={attempt}
          action={markShipped}
          headingLevel="h3"
          isShipped={shipment !== null}
          trackingNumber={shipment?.trackingNumber ?? "1Z999AA10123456784"}
        />
      </div>
      <div className="flex min-w-0 flex-col gap-3 border-t p-4 sm:p-6 lg:border-s lg:border-t-0">
        <div className="flex h-8 items-center justify-between gap-3">
          <h3 className="text-sm/5 font-medium">Activity</h3>
          {shipment ? (
            <Button
              variant="ghost"
              size="sm"
              className="-me-2.5"
              onClick={startOver}
            >
              Start over
            </Button>
          ) : null}
        </div>
        <div
          aria-live="polite"
          className="[--background:var(--card)] sm:min-h-55"
        >
          <OrderTimeline items={history} now={now} />
        </div>
      </div>
    </div>
  );
}
