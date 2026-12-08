"use client";

import { cn } from "@skateshop/ui/lib/utils";
import Link from "next/link";
import { usePathname } from "next/navigation";

interface StorefrontNavProps {
  slug: string;
  storeUrl: string;
  storeHost: string;
}

function getStorefrontSections(slug: string) {
  const base = `/dashboard/${slug}/storefront`;
  return [
    { href: base, label: "Style", isExact: true },
    { href: `${base}/navigation`, label: "Navigation", isExact: false },
    { href: `${base}/pages`, label: "Pages", isExact: false },
  ];
}

function isSectionCurrent(
  pathname: string,
  item: { href: string; isExact: boolean },
) {
  if (item.isExact) return pathname === item.href;
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function StorefrontSidebarNav({
  slug,
  storeUrl,
  storeHost,
}: StorefrontNavProps) {
  const pathname = usePathname();
  const sections = getStorefrontSections(slug);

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
      {sections.map((item) => {
        const isCurrent = isSectionCurrent(pathname, item);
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

export function StorefrontMobileTabs({ slug }: { slug: string }) {
  const pathname = usePathname();
  const sections = getStorefrontSections(slug);
  const pagesPrefix = `/dashboard/${slug}/storefront/pages/`;
  const isPageDetailOnMobile = pathname.startsWith(pagesPrefix);

  return (
    <div
      className={cn(
        "flex flex-col gap-3 px-4 pt-5 pb-1 xl:hidden",
        isPageDetailOnMobile && "hidden lg:flex",
      )}
    >
      <p className="text-xl/7 font-medium tracking-[-0.012em]">Storefront</p>
      <nav
        aria-label="Storefront sections"
        className="flex gap-1.5 overflow-x-auto pb-0.5"
      >
        {sections.map((item) => {
          const isCurrent = isSectionCurrent(pathname, item);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isCurrent ? "page" : undefined}
              className={cn(
                "flex h-7 shrink-0 items-center rounded-full px-2.5 text-xs/7 font-medium whitespace-nowrap shadow-[0_0_0_1px_rgb(0_0_0/8%)] transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/8%)]",
                isCurrent
                  ? "bg-secondary text-foreground"
                  : "text-soft-foreground hover:bg-secondary/60 hover:text-foreground",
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
