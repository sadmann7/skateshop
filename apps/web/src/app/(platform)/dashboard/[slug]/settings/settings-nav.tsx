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

function centerInNav(link: HTMLAnchorElement | null) {
  link?.scrollIntoView({ block: "nearest", inline: "center" });
}

function scrollIntoNav(link: HTMLAnchorElement) {
  link.scrollIntoView({ block: "nearest", inline: "nearest" });
}

export function SettingsNav() {
  const { slug } = useParams<{ slug: string }>();
  const pathname = usePathname();
  const base = `/dashboard/${slug}/settings`;

  return (
    <nav
      aria-label="Settings"
      className="-mx-4 min-w-0 border-b border-border md:mx-0"
    >
      <ul className="-mb-px flex scroll-px-4 scrollbar-none gap-1 overflow-x-auto px-4 md:scroll-px-0 md:gap-6 md:px-0">
        {pages.map((page) => {
          const href = `${base}/${page.segment}`;
          const isCurrent =
            pathname === href || pathname.startsWith(`${href}/`);
          return (
            <li key={page.segment} className="shrink-0">
              <Link
                ref={isCurrent ? centerInNav : undefined}
                href={href}
                aria-current={isCurrent ? "page" : undefined}
                onFocus={(event) => scrollIntoNav(event.currentTarget)}
                className={cn(
                  "flex h-10 items-center border-b-2 px-2.5 text-sm leading-4.5 font-medium whitespace-nowrap transition-colors focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none focus-visible:ring-inset md:px-0",
                  isCurrent
                    ? "border-foreground text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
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
