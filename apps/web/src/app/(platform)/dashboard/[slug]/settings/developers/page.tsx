import type { Metadata } from "next";

import { ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { requireStoreAccess } from "@/lib/store-access";

import { SettingsHeader } from "../settings-header";
import { SettingsSectionSkeleton } from "../settings-skeleton";

export const metadata: Metadata = { title: "Developer settings" };

type DevelopersParams =
  PageProps<"/dashboard/[slug]/settings/developers">["params"];

export default function DeveloperSettingsPage({
  params,
}: PageProps<"/dashboard/[slug]/settings/developers">) {
  return (
    <>
      <SettingsHeader description="Connect email, shipping, accounting and other tools to this store." />
      <Suspense
        fallback={<SettingsSectionSkeleton bodyHeight="h-14.5 sm:h-5.5" />}
      >
        <DeveloperLinks params={params} />
      </Suspense>
    </>
  );
}

async function DeveloperLinks({ params }: { params: DevelopersParams }) {
  const { slug } = await params;
  await requireStoreAccess(slug, "developers");
  const links = [
    {
      href: `/dashboard/${slug}/settings/developers/api-keys`,
      label: "API keys",
      description: "Let other tools read and update products and orders.",
    },
    {
      href: `/dashboard/${slug}/settings/developers/webhooks`,
      label: "Webhooks",
      description: "Send orders, products and stock changes to other tools.",
    },
  ];

  return (
    <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-card">
      {links.map((link) => (
        <li key={link.href}>
          <Link
            href={link.href}
            className="flex items-center gap-4 px-5 py-3.5 transition-colors outline-none hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:-outline-offset-2 focus-visible:ring-inset"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-sm leading-4.5 font-medium text-foreground">
                {link.label}
              </span>
              <span className="text-[0.8125rem] leading-4.5 text-muted-foreground">
                {link.description}
              </span>
            </span>
            <ChevronRightIcon
              aria-hidden="true"
              className="size-4 shrink-0 text-muted-foreground rtl:rotate-180"
            />
          </Link>
        </li>
      ))}
    </ul>
  );
}
