import type { OrderStatus } from "@skateshop/db/orders";

import { cn } from "@skateshop/ui/lib/utils";

import { getOrderStatusLabel } from "@/lib/orders";

const pillStyles: Record<OrderStatus, string> = {
  pending:
    "bg-amber-500/12 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300",
  paid: "bg-emerald-600/12 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300",
  fulfilled:
    "bg-emerald-600/12 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300",
  canceled: "bg-muted text-muted-foreground",
  refunded: "bg-muted text-muted-foreground",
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
        "inline-flex items-center rounded-full px-2 py-0.5 text-xs leading-4 font-medium whitespace-nowrap",
        pillStyles[status],
        className,
      )}
    >
      {getOrderStatusLabel(status)}
    </span>
  );
}
