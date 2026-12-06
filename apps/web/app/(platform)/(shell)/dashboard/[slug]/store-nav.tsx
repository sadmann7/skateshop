"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function StoreNav({ slug }: { slug: string }) {
  const pathname = usePathname();
  const links = [
    { href: `/dashboard/${slug}/products`, label: "Products" },
    { href: `/dashboard/${slug}/payments`, label: "Payments" },
    { href: `/dashboard/${slug}/appearance`, label: "Appearance" },
  ];

  return (
    <nav aria-label="Store" className="flex gap-6 border-b">
      {links.map((link) => {
        const isCurrent =
          pathname === link.href || pathname.startsWith(`${link.href}/`);
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={isCurrent ? "page" : undefined}
            className="-mb-px border-b-2 border-transparent pb-2.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground aria-[current=page]:border-cobalt aria-[current=page]:text-foreground"
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}
