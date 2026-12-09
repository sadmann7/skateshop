"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function PlatformDashboardLink() {
  const pathname = usePathname();
  if (pathname === "/dashboard") return null;

  return (
    <Link
      href="/dashboard"
      className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      Dashboard
    </Link>
  );
}
