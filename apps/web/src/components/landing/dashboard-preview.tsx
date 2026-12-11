import { cn } from "@skateshop/ui/lib/utils";
import {
  ChevronsUpDownIcon,
  CreditCardIcon,
  LayoutGridIcon,
  PackageIcon,
  ReceiptTextIcon,
  SettingsIcon,
  TruckIcon,
} from "lucide-react";

import { storeDisplayWeight } from "./store-preview";

const nav = [
  { label: "Overview", icon: LayoutGridIcon, isActive: true },
  { label: "Products", icon: PackageIcon, count: 13 },
  { label: "Orders", icon: ReceiptTextIcon, count: 4 },
  { label: "Shipping", icon: TruckIcon },
  { label: "Payments", icon: CreditCardIcon },
  { label: "Settings", icon: SettingsIcon },
];

const stats = [
  { label: "Sales", value: "$1,284.50", note: "+18% on last month" },
  { label: "Orders", value: "23", note: "2 waiting on payment" },
  { label: "Average order", value: "$55.85", note: "1.6 items per order" },
  { label: "Stripe balance", value: "$401.10", note: "Next payout Dec 8" },
];

const dailySales = [
  3, 5, 2, 4, 0, 6, 4, 3, 7, 5, 2, 8, 6, 4, 5, 9, 3, 6, 7, 4, 8, 5, 10, 6, 7, 9,
  5, 8, 11, 7,
];

const orders = [
  {
    number: "#1023",
    item: 'Classic Deck 8.25"',
    status: "Paid",
    total: "$59.99",
  },
  {
    number: "#1022",
    item: "Street Wheels 52mm",
    status: "Pending",
    total: "$34.99",
  },
  {
    number: "#1021",
    item: 'Cruiser Complete 22"',
    status: "Fulfilled",
    total: "$89.99",
  },
];

export function DashboardPreview() {
  const maxSales = Math.max(...dailySales);

  return (
    <div className="flex bg-background text-start">
      <div className="hidden w-56 shrink-0 flex-col gap-4 border-e p-3 md:flex">
        <div className="flex items-center gap-2 rounded-lg bg-card p-2 shadow-edge">
          <span
            className="flex size-7 items-center justify-center rounded-md bg-[oklch(0.857_0.175_88.489)] text-xs text-[oklch(0.205_0_0)]"
            style={{ fontWeight: storeDisplayWeight }}
          >
            K
          </span>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate text-[13px]/4 font-medium">
              Kickflip Supply
            </span>
            <span className="truncate text-[11px]/4 text-muted-foreground">
              2 stores
            </span>
          </span>
          <ChevronsUpDownIcon className="size-3.5 text-muted-foreground" />
        </div>
        <ul className="flex flex-col gap-0.5 text-[13px]">
          {nav.map((item) => (
            <li
              key={item.label}
              className={cn(
                "flex h-8 items-center gap-2.5 rounded-md px-2 text-soft-foreground",
                item.isActive && "bg-muted text-foreground",
              )}
            >
              <item.icon className="size-4" />
              <span className="flex-1">{item.label}</span>
              {item.count ? (
                <span className="text-xs text-muted-foreground tabular-nums">
                  {item.count}
                </span>
              ) : null}
            </li>
          ))}
        </ul>
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-6 p-4 sm:p-6">
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-col">
            <span className="text-lg font-medium tracking-[-0.02em]">
              Overview
            </span>
            <span className="text-[13px] text-muted-foreground">
              Last 30 days, prices in USD
            </span>
          </div>
          <div className="flex gap-2">
            <span className="hidden h-8 items-center rounded-md bg-card px-3 text-[13px] font-medium shadow-edge sm:inline-flex">
              View store
            </span>
            <span className="inline-flex h-8 shrink-0 items-center rounded-md bg-primary px-3 text-[13px] font-medium whitespace-nowrap text-primary-foreground">
              Add product
            </span>
          </div>
        </div>
        <div className="grid grid-cols-2 rounded-xl bg-card shadow-edge lg:grid-cols-4">
          {stats.map((stat, index) => (
            <div
              key={stat.label}
              className={cn(
                "flex flex-col gap-1 p-4",
                index % 2 === 1 && "border-s",
                index >= 2 && "max-lg:border-t",
                index === 2 && "lg:border-s",
              )}
            >
              <span className="text-xs text-muted-foreground">
                {stat.label}
              </span>
              <span className="text-xl font-[450] tracking-[-0.03em] tabular-nums sm:text-2xl">
                {stat.value}
              </span>
              <span className="truncate text-[11px] text-muted-foreground">
                {stat.note}
              </span>
            </div>
          ))}
        </div>
        <div className="flex h-28 items-end gap-1 sm:h-36">
          {dailySales.map((sales, index) => (
            <span
              // oxlint-disable-next-line react/no-array-index-key -- The bars are a fixed series with no identity of their own.
              key={index}
              className={cn(
                "flex-1 rounded-t-[3px]",
                index === dailySales.length - 1
                  ? "bg-foreground"
                  : "bg-chart-1",
              )}
              style={{ height: `${Math.max(sales / maxSales, 0.04) * 100}%` }}
            />
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-[3fr_2fr]">
          <div className="flex flex-col">
            <span className="pb-2 text-[13px] font-medium">Recent orders</span>
            <ul className="text-[13px]">
              {orders.map((order) => (
                <li
                  key={order.number}
                  className="flex items-center gap-3 border-t py-2"
                >
                  <span className="tabular-nums">{order.number}</span>
                  <span className="min-w-0 flex-1 truncate text-soft-foreground">
                    {order.item}
                  </span>
                  <span className="hidden items-center gap-1.5 text-muted-foreground sm:flex">
                    <span
                      className={cn(
                        "size-1.5 rounded-full",
                        order.status === "Pending"
                          ? "bg-warning"
                          : order.status === "Paid"
                            ? "bg-success"
                            : "bg-muted-foreground",
                      )}
                    />
                    {order.status}
                  </span>
                  <span className="tabular-nums">{order.total}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="hidden flex-col lg:flex">
            <span className="pb-2 text-[13px] font-medium">
              Needs attention
            </span>
            <div className="flex flex-col border-t py-2 text-[13px]">
              <span>Classic Deck 8.5&quot; is sold out</span>
              <span className="text-muted-foreground">
                Restock it or hide the size.
              </span>
            </div>
            <div className="flex flex-col border-t py-2 text-[13px]">
              <span>Pro Deck has no Spanish copy</span>
              <span className="text-muted-foreground">
                Spanish shoppers see the English one.
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
