import type { OrderStatus } from "@skateshop/db/orders";

import { cn } from "@skateshop/ui/lib/utils";

import { getOrderStatusLabel } from "@/lib/orders";

const dotStyles: Record<OrderStatus, string> = {
  pending: "bg-warning",
  paid: "bg-success",
  fulfilled: "bg-cobalt",
  canceled: "bg-muted-foreground",
  refunded: "border border-muted-foreground",
};

export function OrderStatusPill({
  status,
  className,
}: {
  status: OrderStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex h-5.5 w-max items-center gap-1.5 rounded-full px-2 text-xs leading-4 font-medium whitespace-nowrap text-soft-foreground ring-1 ring-border ring-inset",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn("size-1.5 shrink-0 rounded-full", dotStyles[status])}
      />
      {getOrderStatusLabel(status)}
    </span>
  );
}

export function OrderStatusDot({ status }: { status: OrderStatus }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[0.8125rem] leading-4 text-muted-foreground">
      <span
        aria-hidden="true"
        className={cn("size-1.5 shrink-0 rounded-full", dotStyles[status])}
      />
      {getOrderStatusLabel(status)}
    </span>
  );
}
