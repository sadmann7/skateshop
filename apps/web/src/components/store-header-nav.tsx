"use client";

import { cn } from "@skateshop/ui/lib/utils";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense } from "react";

import type { getTextLanguage } from "@/lib/locales";

export interface HeaderNavLink {
  id: string;
  label: string;
  href: string;
  isExternal: boolean;
  textLanguage: ReturnType<typeof getTextLanguage>;
}

interface StoreHeaderNavProps {
  label: string;
  links: HeaderNavLink[];
}

function normalizePath(value: string) {
  if (value.length > 1 && value.endsWith("/")) return value.slice(0, -1);
  return value;
}

export function StoreHeaderNav(props: StoreHeaderNavProps) {
  if (props.links.length === 0) return null;

  return (
    <Suspense fallback={<StoreHeaderNavInner {...props} pathname="" />}>
      <StoreHeaderNavWithPath {...props} />
    </Suspense>
  );
}

function StoreHeaderNavWithPath(props: StoreHeaderNavProps) {
  const pathname = usePathname();
  return <StoreHeaderNavInner {...props} pathname={pathname} />;
}

function StoreHeaderNavInner({
  label,
  links,
  pathname,
}: StoreHeaderNavProps & { pathname: string }) {
  const currentPath = normalizePath(pathname);

  return (
    <nav
      aria-label={label}
      className="hidden h-10 items-center justify-center gap-7 border-t border-(--s-header-line) px-6 md:flex lg:px-12"
    >
      {links.map((link) => {
        const isCurrent =
          !link.isExternal &&
          currentPath !== "" &&
          currentPath === normalizePath(link.href);
        const className = cn(
          "s-ui inline-flex items-center rounded-(--s-radius-badge) text-[13px]/5 whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-(--s-ring) focus-visible:ring-offset-2 focus-visible:ring-offset-(--s-header-bg) focus-visible:outline-none",
          isCurrent
            ? "font-medium text-(--s-header-fg)"
            : "text-(--s-header-soft) hover:text-(--s-header-fg)",
        );

        if (link.isExternal) {
          return (
            <a
              key={link.id}
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className={className}
            >
              <span {...link.textLanguage}>{link.label}</span>
            </a>
          );
        }

        return (
          <Link
            key={link.id}
            href={link.href}
            aria-current={isCurrent ? "page" : undefined}
            className={className}
          >
            <span {...link.textLanguage}>{link.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
