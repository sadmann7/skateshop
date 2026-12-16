"use client";

import { cn } from "@skateshop/ui/lib/utils";
import Link from "next/link";
import { useParams, usePathname } from "next/navigation";

const pages = [
  { segment: "general", label: "General" },
  { segment: "branding", label: "Branding" },
  { segment: "notifications", label: "Notifications" },
  { segment: "checkout", label: "Checkout" },
  { segment: "domain", label: "Domain" },
  { segment: "developers", label: "Developers" },
];

function scrollIntoNav(link: HTMLAnchorElement | null) {
  link?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

export function SettingsNav() {
  const { slug } = useParams<{ slug: string }>();
  const pathname = usePathname();
  const base = `/dashboard/${slug}/settings`;

  return (
    <nav
      aria-label="Settings"
      className="-mx-4 min-w-0 border-b border-border lg:sticky lg:top-7 lg:mx-0 lg:self-start lg:border-b-0"
    >
      <ul className="-mb-px flex scrollbar-none scroll-px-4 gap-1 overflow-x-auto px-4 lg:mb-0 lg:scroll-px-0 lg:px-0 lg:flex-col lg:gap-0.5 lg:overflow-visible">
        {pages.map((page) => {
          const href = `${base}/${page.segment}`;
          const isCurrent =
            pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={page.segment} className="shrink-0">
              <Link
                ref={isCurrent ? scrollIntoNav : undefined}
                href={href}
                aria-current={isCurrent ? "page" : undefined}
                onFocus={(event) => scrollIntoNav(event.currentTarget)}
                className={cn(
                  "flex h-10 items-center border-b-2 px-2.5 text-sm leading-4.5 whitespace-nowrap transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-inset lg:h-8 lg:rounded-lg lg:border-b-0 lg:px-2",
                  isCurrent
                    ? "border-foreground font-medium text-foreground lg:bg-muted"
                    : "border-transparent text-muted-foreground hover:text-foreground lg:hover:bg-muted/60",
                )}
              >
                {page.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
