import type { Metadata } from "next";

import { auth } from "@clerk/nextjs/server";
import { listOwnerStores } from "@skateshop/db/dashboard";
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
      <h1 className="text-2xl font-semibold tracking-tight">Your stores</h1>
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
        <p className="text-muted-foreground">You don't own a store yet.</p>
      )}
    </main>
  );
}
