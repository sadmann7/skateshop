import { ChevronLeftIcon, ExternalLinkIcon } from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";

import { requireOwnerStore } from "@/lib/owner-store";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import { StoreNav } from "./store-nav";

export default async function StoreDashboardLayout({
  children,
  params,
}: LayoutProps<"/dashboard/[slug]">) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  const host = (await headers()).get("host") ?? "";

  const storeUrl = getStoreUrl(store.slug, host, getRootDomain());

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-14">
      <div className="flex flex-col gap-5">
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1 self-start text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
        >
          <ChevronLeftIcon
            aria-hidden="true"
            className="size-4 rtl:rotate-180"
          />
          Your stores
        </Link>
        <div className="flex flex-col gap-1">
          <h1 className="text-3xl font-extrabold tracking-tight font-stretch-expanded">
            {store.name}
          </h1>
          <a
            href={storeUrl}
            className="inline-flex items-center gap-1.5 self-start text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            {storeUrl.replace(/^https?:\/\//, "")}
            <ExternalLinkIcon aria-hidden="true" className="size-3.5" />
          </a>
        </div>
        <StoreNav slug={store.slug} />
      </div>
      {children}
    </div>
  );
}
