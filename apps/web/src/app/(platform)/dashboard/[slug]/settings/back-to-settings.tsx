"use client";

import { ChevronLeftIcon } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";

export function BackToSettings() {
  const { slug } = useParams<{ slug: string }>();
  return (
    <Link
      href={`/dashboard/${slug}/settings`}
      className="-mb-4 inline-flex items-center gap-0.5 self-start rounded-sm text-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none md:-mb-6"
    >
      <ChevronLeftIcon aria-hidden="true" className="size-4 rtl:rotate-180" />
      Settings
    </Link>
  );
}
