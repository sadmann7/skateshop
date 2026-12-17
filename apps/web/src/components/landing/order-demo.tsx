"use client";

import { cn } from "@skateshop/ui/lib/utils";
import * as React from "react";
import { flushSync } from "react-dom";

import {
  OrderTimeline,
  type OrderTimelineItem,
} from "@/app/(platform)/dashboard/[slug]/orders/[orderId]/order-timeline";
import { ShipOrderForm } from "@/app/(platform)/dashboard/[slug]/orders/[orderId]/ship-order-form";
import { OrderDate } from "@/app/(platform)/dashboard/[slug]/orders/order-date";
import { OrderStatusPill } from "@/app/(platform)/dashboard/[slug]/orders/order-status-pill";
import { formatPrice } from "@/lib/format";

import { demoCurrency, demoOrder, demoOrderNow } from "./demo-data";

const shipDelayMs = 450;

function price(amount: number) {
  return formatPrice(amount, demoCurrency, "en");
}

const itemCount = demoOrder.lines.reduce((sum, line) => sum + line.quantity, 0);
const subtotal = demoOrder.lines.reduce(
  (sum, line) => sum + line.product.price * line.quantity,
  0,
);

const paidHistory: OrderTimelineItem[] = [
  {
    id: "placed",
    time: demoOrder.placedAt,
    actor: "The buyer",
    action: `started checkout · ${itemCount} items held`,
    tone: "info",
  },
  {
    id: "paid",
    time: demoOrder.paidAt,
    actor: "Stripe",
    action: "confirmed the payment",
    tone: "success",
  },
  {
    id: "confirmation",
    time: demoOrder.emailedAt,
    actor: null,
    action: "Order confirmation email sent to the buyer",
    tone: "muted",
  },
];

interface Shipment {
  trackingNumber: string;
  time: Date;
}

export function OrderDemo({ className }: { className?: string }) {
  const [shipment, setShipment] = React.useState<Shipment | null>(null);
  const [resetCount, setResetCount] = React.useState(0);
  const formRef = React.useRef<HTMLDivElement>(null);

  async function markShipped(_state: unknown, formData: FormData) {
    await new Promise((resolve) => setTimeout(resolve, shipDelayMs));
    const value = formData.get("trackingNumber");
    const trackingNumber = typeof value === "string" ? value.trim() : "";
    setShipment({ trackingNumber, time: demoOrderNow });
    return { shippedAt: Date.now() };
  }

  const history: OrderTimelineItem[] = shipment
    ? [
        ...paidHistory,
        {
          id: "shipped",
          time: shipment.time,
          actor: "Dre",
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
      ]
    : paidHistory;

  return (
    <div
      className={cn(
        "grid gap-x-8 gap-y-6 p-4 sm:p-6 md:grid-cols-2 xl:p-8",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-5">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <p className="font-mono text-lg leading-6 font-medium tracking-[-0.02em]">
            {demoOrder.number}
          </p>
          <OrderStatusPill status={shipment ? "fulfilled" : "paid"} />
          <p className="w-full text-[0.8125rem] leading-4 text-muted-foreground">
            <OrderDate date={demoOrder.placedAt} now={demoOrderNow} withTime />
          </p>
        </div>
        <dl className="flex flex-col text-sm">
          {demoOrder.lines.map((line) => (
            <div
              key={line.product.variantId}
              className="flex items-baseline justify-between gap-3 border-t border-border py-2.5"
            >
              <dt className="min-w-0">
                <span className="text-foreground">{line.product.name}</span>{" "}
                <span className="text-muted-foreground">
                  {line.product.variantName} × {line.quantity}
                </span>
              </dt>
              <dd className="shrink-0 font-mono text-[0.8125rem] tabular-nums">
                {price(line.product.price * line.quantity)}
              </dd>
            </div>
          ))}
          <div className="flex items-baseline justify-between gap-3 border-t border-border py-2.5 text-muted-foreground">
            <dt>Shipping</dt>
            <dd className="font-mono text-[0.8125rem] tabular-nums">
              {price(demoOrder.shipping)}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-3 border-y border-border py-2.5 font-medium">
            <dt>Paid by the customer</dt>
            <dd className="font-mono text-[0.8125rem] tabular-nums">
              {price(subtotal + demoOrder.shipping)}
            </dd>
          </div>
        </dl>
        <div ref={formRef} className="contents">
          <ShipOrderForm
            key={resetCount}
            action={markShipped}
            headingLevel="h3"
            isShipped={shipment !== null}
            trackingNumber={shipment?.trackingNumber ?? "1Z999AA10123456784"}
          />
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-sm leading-5 font-medium">Activity</h3>
          {shipment ? (
            <button
              type="button"
              onClick={() => {
                flushSync(() => {
                  setShipment(null);
                  setResetCount((count) => count + 1);
                });
                formRef.current
                  ?.querySelector<HTMLButtonElement>("button[type=submit]")
                  ?.focus();
              }}
              className="rounded-sm text-[0.8125rem] leading-5 text-muted-foreground underline underline-offset-4 transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              Reset the order
            </button>
          ) : null}
        </div>
        <div aria-live="polite">
          <OrderTimeline items={history} now={demoOrderNow} />
        </div>
      </div>
    </div>
  );
}
