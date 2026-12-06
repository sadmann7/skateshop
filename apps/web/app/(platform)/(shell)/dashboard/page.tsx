import type { Metadata } from "next";

import { auth } from "@clerk/nextjs/server";
import { listOwnerStores, maxStoresPerOwner } from "@skateshop/db/dashboard";
import { Button } from "@skateshop/ui/components/button";
import { headers } from "next/headers";
import Link from "next/link";

import { getDb } from "@/lib/db";
import { getRootDomain, getStoreUrl } from "@/lib/tenancy";

export const metadata: Metadata = { title: "Your stores" };

export default async function DashboardPage() {
  const { userId, redirectToSignIn } = await auth();
  if (!userId) return redirectToSignIn();

  const stores = await listOwnerStores(getDb(), userId);
  const host = (await headers()).get("host") ?? "";

  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-8 px-6 py-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">Your stores</h1>
        {stores.length >= maxStoresPerOwner ? (
          <p className="text-sm text-muted-foreground">
            {stores.length} of {maxStoresPerOwner} stores
          </p>
        ) : (
          stores.length > 0 && (
            <Button render={<Link href="/dashboard/new" />}>New store</Button>
          )
        )}
      </div>
      {stores.length > 0 ? (
        <ul className="flex flex-col divide-y rounded-lg border">
          {stores.map((store) => (
            <li
              key={store.id}
              className="flex flex-wrap items-center justify-between gap-4 px-4 py-3"
            >
              <div className="flex flex-col">
                <span className="font-medium">{store.name}</span>
                <span className="text-sm text-muted-foreground">
                  {store.canAcceptPayments
                    ? "Taking payments"
                    : "Payments not set up"}
                </span>
              </div>
              <div className="flex items-center gap-4">
                <a
                  href={getStoreUrl(store.slug, host, getRootDomain())}
                  className="text-sm font-medium underline-offset-4 hover:underline"
                >
                  View store
                </a>
                <Link
                  href={`/dashboard/${store.slug}/products`}
                  className="text-sm font-medium underline-offset-4 hover:underline"
                >
                  Products
                </Link>
                <Link
                  href={`/dashboard/${store.slug}/payments`}
                  className="text-sm font-medium underline-offset-4 hover:underline"
                >
                  Payments
                </Link>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <div className="flex flex-col items-start gap-4 rounded-lg border border-dashed p-6">
          <div className="flex flex-col gap-1">
            <h2 className="font-medium">You don't own a store yet</h2>
            <p className="text-sm text-muted-foreground">
              Pick a name, a subdomain and the languages it sells in. Stripe and
              products come next.
            </p>
          </div>
          <Button render={<Link href="/dashboard/new" />}>
            Create your first store
          </Button>
        </div>
      )}
    </main>
  );
}
