"use client";

import { cn } from "@skateshop/ui/lib/utils";
import Link from "next/link";
import { usePathname } from "next/navigation";

interface StorefrontSubnavProps {
  slug: string;
  storeUrl: string;
  storeHost: string;
}

function getItems(slug: string) {
  return [
    { href: `/dashboard/${slug}/storefront`, label: "Style", isExact: true },
    {
      href: `/dashboard/${slug}/storefront/home`,
      label: "Home page",
      isExact: false,
    },
    {
      href: `/dashboard/${slug}/storefront/navigation`,
      label: "Navigation",
      isExact: false,
    },
    {
      href: `/dashboard/${slug}/storefront/pages`,
      label: "Pages",
      isExact: false,
    },
    {
      href: `/dashboard/${slug}/storefront/blog`,
      label: "Blog",
      isExact: false,
    },
    {
      href: `/dashboard/${slug}/storefront/cart`,
      label: "Cart",
      isExact: false,
    },
  ];
}

export function StorefrontSubnavDesktop({
  slug,
  storeUrl,
  storeHost,
}: StorefrontSubnavProps) {
  const pathname = usePathname();
  const items = getItems(slug);

  return (
    <nav
      aria-label="Storefront"
      className="sticky top-0 hidden h-svh w-46 shrink-0 flex-col gap-0.5 border-e border-border bg-card px-3 py-4 xl:flex"
    >
      <p
        aria-hidden="true"
        className="px-2 pb-2 text-base/6 font-medium tracking-[-0.012em]"
      >
        Storefront
      </p>
      {items.map((item) => {
        const isCurrent = item.isExact
          ? pathname === item.href
          : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isCurrent ? "page" : undefined}
            className={cn(
              "flex h-7 items-center rounded-md px-2 text-[13px]/7 transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none",
              isCurrent
                ? "bg-secondary font-medium text-foreground"
                : "text-soft-foreground hover:bg-secondary/60 hover:text-foreground",
            )}
          >
            {item.label}
          </Link>
        );
      })}
      <a
        href={storeUrl}
        target="_blank"
        rel="noreferrer"
        className="mt-3 truncate border-t border-border px-2 py-2.5 text-xs/4 text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        {storeHost} ↗
      </a>
    </nav>
  );
}

export function StorefrontSubnavMobile({
  slug,
  className,
}: {
  slug: string;
  className?: string;
}) {
  const pathname = usePathname();
  const items = getItems(slug);

  return (
    <div
      className={cn("flex flex-col gap-3 px-4 pt-5 pb-1 xl:hidden", className)}
    >
      <h1 className="text-xl/7 font-medium tracking-[-0.012em]">Storefront</h1>
      <nav
        aria-label="Storefront"
        className="flex gap-1.5 overflow-x-auto py-0.5"
      >
        {items.map((item) => {
          const isCurrent = item.isExact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isCurrent ? "page" : undefined}
              className={cn(
                "flex h-7 shrink-0 items-center rounded-full px-2.5 text-xs/7 font-medium whitespace-nowrap shadow-[0_0_0_1px_rgb(0_0_0/8%)] transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/8%)]",
                isCurrent
                  ? "bg-secondary text-foreground"
                  : "text-soft-foreground hover:text-foreground",
              )}
            >
              {item.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
