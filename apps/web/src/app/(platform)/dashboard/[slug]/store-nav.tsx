"use client";

import {
  canStoreRole,
  type StorePermission,
  type StoreRole,
} from "@skateshop/db/store-roles";
import { cn } from "@skateshop/ui/lib/utils";
import {
  BoxesIcon,
  ChartColumnIcon,
  CreditCardIcon,
  GiftIcon,
  LayersIcon,
  LayoutGridIcon,
  PackageIcon,
  ReceiptIcon,
  SettingsIcon,
  StarIcon,
  StoreIcon,
  TicketPercentIcon,
  TruckIcon,
  UsersIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export interface StoreNavCounts {
  productCount: number;
  collectionCount: number;
  orderCount: number;
}

interface StoreNavProps {
  slug: string;
  role: StoreRole;
  canAcceptPayments: boolean;
  counts: StoreNavCounts;
  variant?: "desktop" | "mobile";
  onNavigate?: () => void;
}

export function getStoreNavItems(
  slug: string,
  role: StoreRole,
  canAcceptPayments: boolean,
  counts: StoreNavCounts,
) {
  const items: {
    href: string;
    permission: StorePermission;
    label: string;
    icon: LucideIcon;
    isExact: boolean;
    count: number;
    hasSetupBadge: boolean;
  }[] = [
    {
      href: `/dashboard/${slug}`,
      permission: "overview",
      label: "Overview",
      icon: LayoutGridIcon,
      isExact: true,
      count: 0,
      hasSetupBadge: false,
    },
    {
      href: `/dashboard/${slug}/analytics`,
      permission: "analytics",
      label: "Analytics",
      icon: ChartColumnIcon,
      isExact: false,
      count: 0,
      hasSetupBadge: false,
    },
    {
      href: `/dashboard/${slug}/products`,
      permission: "products",
      label: "Products",
      icon: PackageIcon,
      isExact: false,
      count: counts.productCount,
      hasSetupBadge: false,
    },
    {
      href: `/dashboard/${slug}/inventory`,
      permission: "inventory",
      label: "Inventory",
      icon: BoxesIcon,
      isExact: false,
      count: 0,
      hasSetupBadge: false,
    },
    {
      href: `/dashboard/${slug}/collections`,
      permission: "collections",
      label: "Collections",
      icon: LayersIcon,
      isExact: false,
      count: counts.collectionCount,
      hasSetupBadge: false,
    },
    {
      href: `/dashboard/${slug}/orders`,
      permission: "orders",
      label: "Orders",
      icon: ReceiptIcon,
      isExact: false,
      count: counts.orderCount,
      hasSetupBadge: false,
    },
    {
      href: `/dashboard/${slug}/customers`,
      permission: "customers",
      label: "Customers",
      icon: UsersIcon,
      isExact: false,
      count: 0,
      hasSetupBadge: false,
    },
    {
      href: `/dashboard/${slug}/reviews`,
      permission: "reviews",
      label: "Reviews",
      icon: StarIcon,
      isExact: false,
      count: 0,
      hasSetupBadge: false,
    },
    {
      href: `/dashboard/${slug}/discounts`,
      permission: "discounts",
      label: "Discounts",
      icon: TicketPercentIcon,
      isExact: false,
      count: 0,
      hasSetupBadge: false,
    },
    {
      href: `/dashboard/${slug}/gift-cards`,
      permission: "giftCards",
      label: "Gift cards",
      icon: GiftIcon,
      isExact: false,
      count: 0,
      hasSetupBadge: false,
    },
    {
      href: `/dashboard/${slug}/storefront`,
      permission: "storefront",
      label: "Storefront",
      icon: StoreIcon,
      isExact: false,
      count: 0,
      hasSetupBadge: false,
    },
    {
      href: `/dashboard/${slug}/shipping`,
      permission: "shipping",
      label: "Shipping",
      icon: TruckIcon,
      isExact: false,
      count: 0,
      hasSetupBadge: false,
    },
    {
      href: `/dashboard/${slug}/payments`,
      permission: "payments",
      label: "Payments",
      icon: CreditCardIcon,
      isExact: false,
      count: 0,
      hasSetupBadge: !canAcceptPayments,
    },
    {
      href: `/dashboard/${slug}/settings`,
      permission: "settings",
      label: "Settings",
      icon: SettingsIcon,
      isExact: false,
      count: 0,
      hasSetupBadge: false,
    },
  ];
  return items.filter((item) => canStoreRole(role, item.permission));
}

export function StoreNav({
  slug,
  role,
  canAcceptPayments,
  counts,
  variant = "desktop",
  onNavigate,
}: StoreNavProps) {
  const pathname = usePathname();
  const items = getStoreNavItems(slug, role, canAcceptPayments, counts);

  if (variant === "mobile") {
    return (
      <nav aria-label="Store" className="flex flex-col gap-0.5">
        {items.map((item) => {
          const isCurrent = item.isExact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isCurrent ? "page" : undefined}
              onClick={onNavigate}
              className={cn(
                "flex h-11 items-center justify-between gap-3 rounded-[10px] px-3 text-base leading-5 transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
                isCurrent
                  ? "bg-muted font-medium text-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <span>{item.label}</span>
              {item.hasSetupBadge ? (
                <span className="inline-flex h-5.5 items-center rounded-full bg-warning/18 px-2 text-xs leading-4 font-medium text-amber-800 dark:text-warning">
                  Set up
                </span>
              ) : null}
            </Link>
          );
        })}
      </nav>
    );
  }

  return (
    <nav aria-label="Store" className="flex flex-col gap-0.5">
      {items.map((item) => {
        const isCurrent = item.isExact
          ? pathname === item.href
          : pathname === item.href || pathname.startsWith(`${item.href}/`);
        const Icon = item.icon;

        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isCurrent ? "page" : undefined}
            className={cn(
              "flex h-8 items-center gap-2.5 rounded-lg px-2 text-sm leading-4.5 transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              isCurrent
                ? "bg-muted font-medium text-foreground"
                : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
            )}
          >
            <Icon
              aria-hidden="true"
              className={cn(
                "size-4 shrink-0",
                isCurrent ? "text-foreground" : "text-muted-foreground",
              )}
            />
            <span className="flex-1 truncate">{item.label}</span>
            {item.count > 0 ? (
              <span className="font-mono text-xs leading-4 text-muted-foreground tabular-nums">
                {item.count}
              </span>
            ) : null}
            {item.hasSetupBadge && !isCurrent ? (
              <>
                <span
                  aria-hidden="true"
                  className="size-1.5 shrink-0 rounded-full bg-warning"
                />
                <span className="sr-only">Setup required</span>
              </>
            ) : null}
          </Link>
        );
      })}
    </nav>
  );
}
