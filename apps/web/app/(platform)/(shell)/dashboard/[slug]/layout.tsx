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

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-8 px-6 py-10">
      <div className="flex flex-col gap-4">
        <Link href="/dashboard" className="text-sm text-muted-foreground">
          Your stores
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl font-semibold tracking-tight">
            {store.name}
          </h1>
          <a
            href={getStoreUrl(store.slug, host, getRootDomain())}
            className="text-sm font-medium underline-offset-4 hover:underline"
          >
            View store
          </a>
        </div>
        <StoreNav slug={store.slug} />
      </div>
      {children}
    </div>
  );
}
