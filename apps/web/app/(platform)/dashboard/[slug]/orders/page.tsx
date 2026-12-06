import type { Metadata } from "next";

import { Button } from "@skateshop/ui/components/button";
import { ReceiptIcon } from "lucide-react";
import { headers } from "next/headers";
import Link from "next/link";

import { requireOwnerStore } from "@/lib/owner-store";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

import { PageHeader } from "../page-header";
import { CopyStoreLinkButton } from "./copy-store-link-button";

export const metadata: Metadata = { title: "Orders" };

export default async function OrdersPage({
  params,
}: PageProps<"/dashboard/[slug]/orders">) {
  const { slug } = await params;
  const store = await requireOwnerStore(slug);
  const host = (await headers()).get("host") ?? "";
  const storeUrl = getStoreUrl(store.slug, host, getRootDomain());

  return (
    <main className="flex flex-col gap-6 md:gap-8">
      <PageHeader
        title="Orders"
        description="Paid orders land here, newest first."
      />
      <div className="overflow-hidden rounded-2xl border border-border bg-card">
        <div
          aria-hidden="true"
          className="hidden h-10 items-center border-b border-border px-5 text-xs text-muted-foreground sm:grid sm:grid-cols-[1fr_1.4fr_1.2fr_1fr_auto]"
        >
          <span>Order</span>
          <span>Customer</span>
          <span>Items</span>
          <span>Status</span>
          <span className="text-end">Total</span>
        </div>
        <div className="flex flex-col items-center gap-4 px-6 py-16 text-center sm:px-8 sm:py-18">
          <span
            aria-hidden="true"
            className="flex size-11 items-center justify-center rounded-xl bg-muted text-muted-foreground"
          >
            <ReceiptIcon className="size-5" />
          </span>
          <div className="flex flex-col gap-1.5">
            <h2 className="text-lg leading-6 font-semibold text-foreground">
              No orders yet
            </h2>
            <p className="max-w-[400px] text-sm leading-5 text-muted-foreground">
              {store.canAcceptPayments
                ? `Share ${store.name}'s link to get your first order. Every paid order shows up here.`
                : `${store.name} can't take orders until payments are on. Once they are, every paid order shows up here.`}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            {store.canAcceptPayments ? (
              <>
                <CopyStoreLinkButton url={storeUrl} variant="default" />
                <Button variant="outline" render={<a href={storeUrl} />}>
                  View store
                </Button>
              </>
            ) : (
              <>
                <Button
                  render={<Link href={`/dashboard/${store.slug}/payments`} />}
                >
                  Set up payments
                </Button>
                <CopyStoreLinkButton url={storeUrl} />
              </>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}
